import React from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface MarkdownTextProps {
  content: string;
  color: string;
  isUser?: boolean;
  fontSize?: number;
  lineHeight?: number;
}

const INLINE_PATTERN =
  /(\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;

function stripStrayMarkers(text: string): string {
  // Remove stray sequences of ***, **, or orphaned markdown heading prefixes
  return text.replace(/\*{2,}/g, '');
}

function renderInline(
  text: string,
  baseColor: string,
  codeBg: string,
  linkColor: string,
  fontSize: number,
  keyPrefix: string
): React.ReactNode[] {
  if (!text) return [];
  const parts = String(text).split(INLINE_PATTERN);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (!part) return null;

    if (part.startsWith('***') && part.endsWith('***') && part.length > 6) {
      return (
        <Text key={key} style={[styles.bold, styles.italic, { color: baseColor }]}>
          {part.slice(3, -3)}
        </Text>
      );
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <Text key={key} style={[styles.bold, { color: baseColor }]}>
          {part.slice(2, -2)}
        </Text>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <Text key={key} style={[styles.italic, { color: baseColor }]}>
          {part.slice(1, -1)}
        </Text>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <Text
          key={key}
          style={[
            styles.code,
            {
              backgroundColor: codeBg,
              color: baseColor,
              fontSize: Math.max(11, fontSize - 1),
            },
          ]}
        >
          {` ${part.slice(1, -1)} `}
        </Text>
      );
    }

    const linkMatch = part.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (linkMatch) {
      const label = linkMatch[1];
      const url = linkMatch[2];
      return (
        <Text
          key={key}
          style={[styles.link, { color: linkColor }]}
          onPress={() => {
            Linking.openURL(url).catch(() => undefined);
          }}
        >
          {label}
        </Text>
      );
    }

    return <Text key={key}>{stripStrayMarkers(part)}</Text>;
  });
}

/**
 * Native React Native Markdown renderer for AI assistant responses.
 * Cleanly renders headings, horizontal rules, bullet/numbered lists,
 * bold, italic, bold-italic, inline code, and links with zero extra dependencies.
 */
export const MarkdownText: React.FC<MarkdownTextProps> = ({
  content,
  color,
  isUser = false,
  fontSize = 13,
  lineHeight = 19,
}) => {
  const { colors } = useTheme();
  const codeBg = isUser ? 'rgba(255,255,255,0.18)' : colors.surfaceAlt;
  const linkColor = isUser ? '#FFFFFF' : colors.primary;
  const dividerColor = isUser ? 'rgba(255,255,255,0.35)' : colors.border;

  const lines = String(content || '').split(/\r?\n/);
  const blocks: React.ReactNode[] = [];

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      return;
    }

    // Horizontal rule: ---, ***, ___
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      blocks.push(<View key={`hr-${index}`} style={[styles.hr, { backgroundColor: dividerColor }]} />);
      return;
    }

    // Headings: # / ## / ### / ####
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingSize = level === 1 ? fontSize + 3 : level === 2 ? fontSize + 2 : fontSize + 1;
      blocks.push(
        <Text
          key={`h-${index}`}
          style={{
            color,
            fontSize: headingSize,
            lineHeight: headingSize + 6,
            fontWeight: '800',
            marginTop: blocks.length > 0 ? 4 : 0,
          }}
        >
          {renderInline(headingMatch[2], color, codeBg, linkColor, headingSize, `h-${index}`)}
        </Text>
      );
      return;
    }

    // Unordered list: - item, * item, • item
    const ulMatch = line.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      blocks.push(
        <View key={`ul-${index}`} style={styles.listRow}>
          <Text style={[styles.bullet, { color, fontSize, lineHeight }]}>•</Text>
          <Text style={{ flex: 1, color, fontSize, lineHeight }}>
            {renderInline(ulMatch[1], color, codeBg, linkColor, fontSize, `ul-${index}`)}
          </Text>
        </View>
      );
      return;
    }

    // Ordered list: 1. item
    const olMatch = line.match(/^(\d+\.)\s+(.+)$/);
    if (olMatch) {
      blocks.push(
        <View key={`ol-${index}`} style={styles.listRow}>
          <Text style={[styles.olMarker, { color, fontSize, lineHeight }]}>{olMatch[1]}</Text>
          <Text style={{ flex: 1, color, fontSize, lineHeight }}>
            {renderInline(olMatch[2], color, codeBg, linkColor, fontSize, `ol-${index}`)}
          </Text>
        </View>
      );
      return;
    }

    // Regular paragraph
    blocks.push(
      <Text key={`p-${index}`} style={{ color, fontSize, lineHeight }}>
        {renderInline(line, color, codeBg, linkColor, fontSize, `p-${index}`)}
      </Text>
    );
  });

  if (blocks.length === 0) {
    return null;
  }

  return <View style={styles.container}>{blocks}</View>;
};

const styles = StyleSheet.create({
  container: {
    gap: 5,
  },
  bold: {
    fontWeight: '700',
  },
  italic: {
    fontStyle: 'italic',
  },
  code: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    borderRadius: 4,
    overflow: 'hidden',
  },
  link: {
    textDecorationLine: 'underline',
    fontWeight: '600',
  },
  hr: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 4,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingLeft: 4,
    gap: 6,
  },
  bullet: {
    fontWeight: '700',
    width: 10,
  },
  olMarker: {
    fontWeight: '700',
    minWidth: 18,
  },
});
