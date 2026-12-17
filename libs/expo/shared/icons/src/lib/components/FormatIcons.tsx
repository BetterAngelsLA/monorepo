import { getReplayUnmaskProps } from '@monorepo/expo/shared/static';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';

type TIconProps = {
  color: string;
  size?: number;
};

const common = (size = 22) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none' as const,
  ...getReplayUnmaskProps(),
});

export function FormatBoldIcon({ color, size }: TIconProps) {
  return (
    <Svg {...common(size)}>
      <Path
        d="M7 5h5.2a3.8 3.8 0 0 1 0 7.6H7V5Z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M7 12.6h6a3.7 3.7 0 0 1 0 7.4H7v-7.4Z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function FormatItalicIcon({ color, size }: TIconProps) {
  return (
    <Svg {...common(size)}>
      <Path
        d="M10 5h7M7 19h7M14 5l-4 14"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function FormatUnderlineIcon({ color, size }: TIconProps) {
  return (
    <Svg {...common(size)}>
      <Path
        d="M7 4v6a5 5 0 0 0 10 0V4M5 20h14"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function FormatBulletListIcon({ color, size }: TIconProps) {
  return (
    <Svg {...common(size)}>
      <Circle cx={5} cy={7} r={1.6} fill={color} />
      <Circle cx={5} cy={12} r={1.6} fill={color} />
      <Circle cx={5} cy={17} r={1.6} fill={color} />
      <Path
        d="M9 7h11M9 12h11M9 17h11"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function FormatNumberedListIcon({ color, size }: TIconProps) {
  return (
    <Svg {...common(size)}>
      {(
        [
          ['1', 9],
          ['2', 16],
          ['3', 23],
        ] as const
      ).map(([label, y]) => (
        <SvgText
          key={label}
          x={2}
          y={y}
          fill={color}
          fontSize={8}
          fontFamily="Poppins-SemiBold"
        >
          {label}
        </SvgText>
      ))}
      <Path
        d="M8 6h13M8 13h13M8 20h13"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function FormatCheckboxListIcon({ color, size }: TIconProps) {
  return (
    <Svg {...common(size)}>
      <Rect
        x={4}
        y={4}
        width={16}
        height={16}
        rx={3}
        stroke={color}
        strokeWidth={2}
      />
      <Path
        d="m8 12 3 3 5-6"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function FormatQuoteIcon({ color, size }: TIconProps) {
  return (
    <Svg {...common(size)}>
      <Path
        d="M9 7H5v6h4v4H5M19 7h-4v6h4v4h-4"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
