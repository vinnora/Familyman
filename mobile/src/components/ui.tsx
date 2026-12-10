import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { colors } from '@/lib/constants';
import { initials, isValidDate } from '@/lib/format';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Screen({ children, scroll = true, padded = true }: { children: ReactNode; scroll?: boolean; padded?: boolean }) {
  const body = scroll ? (
    <ScrollView contentContainerStyle={[padded && styles.padded, { paddingBottom: 40 }]} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, padded && styles.padded]}>{children}</View>
  );
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      {body}
    </KeyboardAvoidingView>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function H1({ children }: { children: ReactNode }) {
  return <Text style={styles.h1}>{children}</Text>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.section}>{children}</Text>
      {action && (
        <Pressable onPress={action.onPress} hitSlop={8}>
          <Text style={styles.link}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<any> }) {
  return <Text style={[styles.muted, style]}>{children}</Text>;
}

type ButtonProps = {
  title: string;
  onPress: () => void | Promise<void>;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
};

export function Button({ title, onPress, variant = 'primary', loading, disabled, icon, style }: ButtonProps) {
  const bg = { primary: colors.primary, secondary: colors.primarySoft, danger: colors.dangerSoft, ghost: 'transparent' }[variant];
  const fg = { primary: '#fff', secondary: colors.primary, danger: colors.danger, ghost: colors.primary }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }, style]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon && <Ionicons name={icon} size={18} color={fg} style={{ marginRight: 6 }} />}
          <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor="#9CA3AF" {...props} style={[styles.input, props.multiline && { height: 90, textAlignVertical: 'top' }, props.style]} />
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

/** Date entry as YYYY-MM-DD with validation hint (works the same on every platform). */
export function DateField({ label, value, onChangeText, optional }: { label: string; value: string; onChangeText: (s: string) => void; optional?: boolean }) {
  const bad = value.length > 0 && !isValidDate(value);
  return (
    <Field
      label={label + (optional ? ' (optional)' : '')}
      value={value}
      onChangeText={onChangeText}
      placeholder="YYYY-MM-DD"
      keyboardType="numbers-and-punctuation"
      maxLength={10}
      error={bad ? 'Use the format YYYY-MM-DD' : undefined}
    />
  );
}

/** Horizontal chip selector. */
export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label?: string;
  options: readonly (T | { value: T; label: string })[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <View style={{ marginBottom: 14 }}>
      {label && <Text style={styles.label}>{label}</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {options.map((o) => {
          const v = typeof o === 'string' ? o : o.value;
          const l = typeof o === 'string' ? o : o.label;
          const active = v === value;
          return (
            <Pressable key={v} onPress={() => onChange(v)} style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && { color: '#fff' }]}>{l}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Chip selector allowing several values. */
export function MultiChips({
  label,
  options,
  value,
  onChange,
}: {
  label?: string;
  options: { value: string; label: string; disabled?: boolean }[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  return (
    <View style={{ marginBottom: 14 }}>
      {label && <Text style={styles.label}>{label}</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o) => {
          const active = value.includes(o.value);
          return (
            <Pressable
              key={o.value}
              disabled={o.disabled}
              onPress={() => onChange(active ? value.filter((v) => v !== o.value) : [...value, o.value])}
              style={[styles.chip, active && styles.chipActive, o.disabled && { opacity: 0.4 }]}
            >
              <Text style={[styles.chipText, active && { color: '#fff' }]}>
                {active ? '✓ ' : ''}
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.segment}>
      {options.map((o) => (
        <Pressable key={o.value} onPress={() => onChange(o.value)} style={[styles.segmentItem, o.value === value && styles.segmentActive]}>
          <Text style={[styles.segmentText, o.value === value && { color: colors.primary }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Avatar({ uri, name, size = 44, icon }: { uri?: string | null; name?: string; size?: number; icon?: IconName }) {
  const s = { width: size, height: size, borderRadius: size / 2 };
  if (uri) return <Image source={{ uri }} style={[s, { backgroundColor: colors.border }]} />;
  return (
    <View style={[s, styles.avatarFallback]}>
      {icon ? (
        <Ionicons name={icon} size={size * 0.5} color={colors.primary} />
      ) : (
        <Text style={{ color: colors.primary, fontWeight: '700', fontSize: size * 0.38 }}>{initials(name ?? '?')}</Text>
      )}
    </View>
  );
}

/** Tappable avatar that shows a camera badge, for edit forms. */
export function PhotoPicker({ uri, name, icon, onPress, busy }: { uri?: string | null; name?: string; icon?: IconName; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable onPress={onPress} style={{ alignSelf: 'center', marginBottom: 18 }}>
      <Avatar uri={uri} name={name} icon={icon} size={96} />
      <View style={styles.cameraBadge}>
        {busy ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="camera" size={16} color="#fff" />}
      </View>
    </Pressable>
  );
}

export function ListRow({
  title,
  subtitle,
  right,
  left,
  onPress,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  left?: ReactNode;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.listRow, pressed && { backgroundColor: '#FAFAFA' }]}>
      {left}
      <View style={{ flex: 1, marginLeft: left ? 12 : 0 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        {!!subtitle && (
          <Text style={styles.muted} numberOfLines={2}>
            {subtitle}
          </Text>
        )}
      </View>
      {right}
      {onPress && !right && <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
    </Pressable>
  );
}

export function Badge({ text, tone = 'primary' }: { text: string; tone?: 'primary' | 'success' | 'warning' | 'danger' }) {
  const map = {
    primary: [colors.primarySoft, colors.primary],
    success: [colors.successSoft, colors.success],
    warning: [colors.warningSoft, colors.warning],
    danger: [colors.dangerSoft, colors.danger],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

export function Progress({ value, tone }: { value: number; tone?: string }) {
  const pct = Math.max(0, Math.min(1, value));
  const color = tone ?? (value > 1 ? colors.danger : value > 0.85 ? colors.warning : colors.primary);
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${pct * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={44} color={colors.muted} />
      <Text style={[styles.rowTitle, { marginTop: 10 }]}>{title}</Text>
      {!!text && <Text style={[styles.muted, { textAlign: 'center', marginTop: 4 }]}>{text}</Text>}
      {action && <View style={{ marginTop: 14, alignSelf: 'stretch' }}>{action}</View>}
    </View>
  );
}

export function Loading() {
  return (
    <View style={[styles.screen, { alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}

export function Fab({ onPress, icon = 'add' }: { onPress: () => void; icon?: IconName }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.fab, pressed && { opacity: 0.85 }]}>
      <Ionicons name={icon} size={28} color="#fff" />
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  padded: { padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center' },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  h1: { fontSize: 24, fontWeight: '700', color: colors.text, marginBottom: 6 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, marginBottom: 8 },
  section: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  link: { color: colors.primary, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 13 },
  label: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 6 },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 13 : 10,
    fontSize: 16,
    color: colors.text,
  },
  error: { color: colors.danger, fontSize: 12, marginTop: 4 },
  button: { borderRadius: 12, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  buttonText: { fontSize: 16, fontWeight: '600' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontWeight: '500' },
  segment: { flexDirection: 'row', backgroundColor: '#E9EAF0', borderRadius: 12, padding: 3, marginBottom: 12 },
  segmentItem: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 10 },
  segmentActive: { backgroundColor: '#fff' },
  segmentText: { fontWeight: '600', color: colors.muted },
  avatarFallback: { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    backgroundColor: colors.primary,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  listRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  rowTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, alignSelf: 'flex-start' },
  progressTrack: { height: 8, backgroundColor: '#ECEDF3', borderRadius: 4, overflow: 'hidden', marginTop: 8 },
  progressFill: { height: 8, borderRadius: 4 },
  empty: { alignItems: 'center', padding: 32 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
});
