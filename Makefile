.PHONY: help tools setup start stop restart expo up wait-db open down migrate fresh test test-parallel front front-web

COMPOSE  = cd backend && docker compose
APP      = docker exec laravel-app
SESSION  = lagapay
# OPEN=0 starts without opening browser tabs (restart uses it: the tabs from the first start are still there).
OPEN    ?= 1
EXPO_WEB = $(if $(filter 1,$(OPEN)),--web,)
TEST_ENV = -e APP_ENV=testing -e SESSION_DRIVER=array -e CACHE_STORE=array -e LOG_CHANNEL=null \
           -e DB_CONNECTION=sqlite -e DB_DATABASE=:memory: -e DB_URL=

help:
	@echo "make setup      - first time: tools, .env, containers, packages, database"
	@echo "make tools      - install tmux if it's missing (part of setup)"
	@echo "make start      - start containers + Expo"
	@echo "make stop       - stop containers + Expo"
	@echo "make restart    - stop everything, wait until it's down, start again (no new browser tabs)"
	@echo "make expo       - show Expo (QR code, r = reload); Ctrl+b then d to go back"
	@echo "make up         - start containers only (also picks up .env changes) and open the site"
	@echo "make open       - open the site (APP_URL) in your browser"
	@echo "make down       - stop containers only"
	@echo "make migrate    - run new migrations"
	@echo "make fresh      - empty the database and fill it with seed data"
	@echo "make test       - run the backend tests"
	@echo "make test-parallel - run the tests with simultaneous payments (own database lagapay_test)"
	@echo "make front      - start Expo in this terminal"
	@echo "make front-web  - start Expo on web"

tools:
	@command -v docker >/dev/null || { echo "Docker is missing: install Docker Desktop (with WSL integration)"; exit 1; }
	@command -v npm >/dev/null || { echo "Node/npm is missing: install Node (e.g. via nvm)"; exit 1; }
	@command -v tmux >/dev/null && exit 0; \
	echo "tmux not found, installing..."; \
	if command -v apt-get >/dev/null; then sudo apt-get update && sudo apt-get install -y tmux; \
	elif command -v brew >/dev/null; then brew install tmux; \
	else echo "Install tmux yourself: https://github.com/tmux/tmux/wiki/Installing"; exit 1; fi

# Safe to run again: keeps an existing .env and APP_KEY. Seeds only when the database is still empty.
setup: tools
	test -f backend/.env || cp backend/.env.example backend/.env
	$(COMPOSE) up -d --build
	$(APP) composer install
	@# Only a new .env gets a key. The containers read .env when they are created, so recreate them afterwards.
	grep -q '^APP_KEY=.\+' backend/.env || { $(APP) php artisan key:generate && $(COMPOSE) up -d; }
	@$(MAKE) --no-print-directory wait-db
	@if $(APP) php artisan migrate:status >/dev/null 2>&1; then $(APP) php artisan migrate --force; \
	else $(APP) php artisan migrate --seed --force; fi
	cd frontend && npm install

start: up
	@command -v tmux >/dev/null || { echo "tmux is missing: run make tools"; exit 1; }
	@tmux has-session -t $(SESSION) 2>/dev/null \
		&& echo "Expo is already running" \
		|| tmux new-session -d -s $(SESSION) -c "$(CURDIR)/frontend" "npx expo start $(EXPO_WEB); echo; echo 'Expo stopped. Press Enter to close.'; read x"
	@echo "Running.\n - 'make expo' shows Expo; Ctrl+b then d to go back\n - 'make stop' stops everything."

stop:
	@tmux kill-session -t $(SESSION) 2>/dev/null && echo "Expo stopped" || echo "Expo wasn't running"
	$(COMPOSE) stop

# Make runs prerequisites in no guaranteed order, so restart calls stop and start itself, one after the other.
restart:
	@$(MAKE) --no-print-directory stop
	@echo "Waiting until everything is down..."
	@for i in $$(seq 15); do pgrep -f "[e]xpo start" >/dev/null || break; sleep 1; done; \
	pgrep -f "[e]xpo start" >/dev/null && { echo "Expo is still running after 15s"; exit 1; }; \
	test -z "$$($(COMPOSE) ps -q)" || { echo "Containers are still running"; exit 1; }
	@$(MAKE) --no-print-directory start OPEN=0
	@echo "Restarted. Reload your open browser tabs (F5)."

expo:
	@tmux attach -t $(SESSION) 2>/dev/null || echo "Expo isn't running: make start"

up:
	$(COMPOSE) up -d
	@$(MAKE) --no-print-directory open

# Waits until Laravel can reach the database (MariaDB needs a few seconds after the container starts).
wait-db:
	@echo "Waiting for the database..."
	@for i in $$(seq 30); do $(APP) php artisan tinker --execute='DB::select("select 1");' >/dev/null 2>&1 && exit 0; sleep 2; done; \
	echo "Database not reachable after 60s: check 'cd backend && docker compose logs db'"; exit 1

# Opens APP_URL from backend/.env in the browser once the database and the site answer (WSL, macOS or Linux).
open: wait-db
	@[ "$(OPEN)" = "1" ] || exit 0; \
	url=$$(grep '^APP_URL=' backend/.env | cut -d= -f2- | tr -d '"\r'); \
	for i in $$(seq 30); do curl -s -o /dev/null "$$url" && break; sleep 1; done; \
	if command -v explorer.exe >/dev/null; then explorer.exe "$$url" || true; \
	elif command -v open >/dev/null; then open "$$url"; \
	elif command -v xdg-open >/dev/null; then xdg-open "$$url" >/dev/null 2>&1; \
	else echo "Open $$url in your browser"; fi

down:
	$(COMPOSE) down

migrate:
	$(APP) php artisan migrate

fresh:
	$(APP) php artisan migrate:fresh --seed

test:
	docker exec $(TEST_ENV) laravel-app php artisan test

# These need real row locks, so MariaDB: in a database of their own, next to yours.
test-parallel:
	@docker exec mariadb-db sh -c 'mariadb -uroot -p"$$MYSQL_ROOT_PASSWORD" -e "CREATE DATABASE IF NOT EXISTS lagapay_test; GRANT ALL ON lagapay_test.* TO $$MYSQL_USER"'
	docker exec $(TEST_ENV) -e DB_CONNECTION=mysql -e DB_DATABASE=lagapay_test laravel-app php artisan test --testsuite=Parallel

front:
	cd frontend && npx expo start

front-web:
	cd frontend && npx expo start --web
