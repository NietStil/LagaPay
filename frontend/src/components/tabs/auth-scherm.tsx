import type { ReactNode } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorBanner, TabTitle } from '@/components/lagapay';

export interface AuthSchermProps {
  titel: string;
  tekst?: string;
  fout?: string | null;
  children: ReactNode;
  /** Link at the bottom, e.g. "Nog geen account?" + "Registreren". */
  voet?: { vraag: string; actie: string; onPress: () => void };
}

/** Frame of the screens you see before logging in: title, error, fields straight on the page, one link at the bottom. */
export function AuthScherm({ titel, tekst, fout, children, voet }: AuthSchermProps) {
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-ocean-bg"
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 24, paddingHorizontal: 20 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <SafeAreaView edges={['top', 'left', 'right']} className="mx-auto my-auto w-full max-w-md">
            <View className="gap-5">
              <View className="mb-1">
                <TabTitle>{titel}</TabTitle>
                {tekst ? <Text className="mt-2 text-[15px] leading-[22px] text-ocean-zacht">{tekst}</Text> : null}
              </View>

              {fout ? <ErrorBanner message={fout} /> : null}

              {children}

              {voet ? (
                <View className="flex-row flex-wrap items-center justify-center">
                  <Text className="text-[15px] text-ocean-zacht">{voet.vraag} </Text>
                  <Pressable
                    onPress={voet.onPress}
                    accessibilityRole="link"
                    className="min-h-11 justify-center px-1 active:opacity-70"
                  >
                    <Text className="text-[15px] font-semibold text-ocean-accent">{voet.actie}</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </SafeAreaView>
        </ScrollView>
      </TouchableWithoutFeedback>
    </KeyboardAvoidingView>
  );
}
