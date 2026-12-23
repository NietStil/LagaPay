import Svg, { Ellipse, Path } from 'react-native-svg';

import { kleuren } from './kleuren';

/** Top of each coin, bottom one first. */
const MUNTEN = [74, 56, 38, 20];

/** Small straight stack of coins in one teal, decoration next to a saldo in munten. On a bg-ocean-vlak surface. */
export function MuntStapel({ breedte = 64 }: { breedte?: number }) {
  return (
    <Svg width={breedte} height={(breedte * 106) / 104} viewBox="0 1 104 106">
      {MUNTEN.map((y) => (
        <Path
          key={y}
          d={`M2 ${y}v14c0 9 22 16 50 16s50-7 50-16v-14z`}
          fill={kleuren.accent}
          stroke={kleuren.vlak}
          strokeWidth={4}
        />
      ))}
      <Ellipse cx={52} cy={20} rx={50} ry={17} fill={kleuren.accent} stroke={kleuren.vlak} strokeWidth={4} />
    </Svg>
  );
}
