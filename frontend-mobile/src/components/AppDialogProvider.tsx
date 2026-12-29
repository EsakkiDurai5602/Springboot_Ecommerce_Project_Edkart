import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, CheckCircle2, Info, ShieldBan, X } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';

export type DialogTone = 'primary' | 'success' | 'warning' | 'danger' | 'info';

export interface DialogAction {
  text: string;
  tone?: DialogTone | 'outline';
  onPress?: () => void | Promise<void>;
}

interface AlertOptions {
  title: string;
  message?: string;
  tone?: DialogTone;
  buttonText?: string;
  onPress?: () => void | Promise<void>;
}

interface ConfirmOptions {
  title: string;
  message?: string;
  tone?: DialogTone;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void | Promise<void>;
  actions?: DialogAction[];
}

interface PromptOptions {
  title: string;
  message?: string;
  tone?: DialogTone;
  label?: string;
  placeholder?: string;
  defaultValue?: string;
  chips?: string[];
  confirmText?: string;
  cancelText?: string;
  required?: boolean;
  onSubmit: (value: string) => void | Promise<void>;
}

type DialogState =
  | { kind: 'alert'; opts: AlertOptions }
  | { kind: 'confirm'; opts: ConfirmOptions }
  | { kind: 'prompt'; opts: PromptOptions }
  | null;

interface ToastState {
  id: number;
  message: string;
  tone: DialogTone;
}

interface AppDialogContextValue {
  showAlert: (opts: AlertOptions) => void;
  showConfirm: (opts: ConfirmOptions) => void;
  showPrompt: (opts: PromptOptions) => void;
  showToast: (message: string, tone?: DialogTone, durationMs?: number) => void;
}

const AppDialogContext = createContext<AppDialogContextValue | null>(null);

const TONE_COLORS: Record<DialogTone, { bg: string; fg: string; border: string; solid: string }> = {
  primary: { bg: 'rgba(37,99,235,0.14)', fg: '#2563EB', border: 'rgba(37,99,235,0.35)', solid: '#2563EB' },
  success: { bg: 'rgba(16,185,129,0.14)', fg: '#059669', border: 'rgba(16,185,129,0.35)', solid: '#059669' },
  warning: { bg: 'rgba(245,158,11,0.16)', fg: '#D97706', border: 'rgba(245,158,11,0.40)', solid: '#D97706' },
  danger: { bg: 'rgba(225,29,72,0.14)', fg: '#E11D48', border: 'rgba(225,29,72,0.35)', solid: '#E11D48' },
  info: { bg: 'rgba(6,182,212,0.14)', fg: '#0891B2', border: 'rgba(6,182,212,0.35)', solid: '#0891B2' },
};

const renderToneIcon = (tone: DialogTone, size = 24) => {
  const color = TONE_COLORS[tone].fg;
  if (tone === 'success') return <CheckCircle2 size={size} color={color} />;
  if (tone === 'danger') return <ShieldBan size={size} color={color} />;
  if (tone === 'warning') return <AlertTriangle size={size} color={color} />;
  return <Info size={size} color={color} />;
};

export const AppDialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [promptValue, setPromptValue] = useState('');
  const [promptError, setPromptError] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastSeq = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scaleAnim = useRef(new Animated.Value(0.92)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  const animateIn = useCallback(() => {
    scaleAnim.setValue(0.92);
    opacityAnim.setValue(0);
    Animated.parallel([
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, damping: 18, stiffness: 260 }),
      Animated.timing(opacityAnim, { toValue: 1, duration: 150, useNativeDriver: true }),
    ]).start();
  }, [opacityAnim, scaleAnim]);

  const close = useCallback(() => {
    setDialog(null);
    setPromptError('');
  }, []);

  const showAlert = useCallback((opts: AlertOptions) => {
    setDialog({ kind: 'alert', opts });
    animateIn();
  }, [animateIn]);

  const showConfirm = useCallback((opts: ConfirmOptions) => {
    setDialog({ kind: 'confirm', opts });
    animateIn();
  }, [animateIn]);

  const showPrompt = useCallback((opts: PromptOptions) => {
    setPromptValue(opts.defaultValue || '');
    setPromptError('');
    setDialog({ kind: 'prompt', opts });
    animateIn();
  }, [animateIn]);

  const showToast = useCallback((message: string, tone: DialogTone = 'info', durationMs = 2800) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastSeq.current += 1;
    const id = toastSeq.current;
    setToast({ id, message, tone });
    toastTimer.current = setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, durationMs);
  }, []);

  const value = useMemo(
    () => ({ showAlert, showConfirm, showPrompt, showToast }),
    [showAlert, showConfirm, showPrompt, showToast]
  );

  const tone: DialogTone = dialog?.opts.tone || 'primary';
  const palette = TONE_COLORS[tone];

  const handleActionPress = (cb?: () => void | Promise<void>) => {
    close();
    if (cb) {
      setTimeout(() => {
        Promise.resolve(cb()).catch(() => {});
      }, 20);
    }
  };

  const handlePromptSubmit = () => {
    if (dialog?.kind !== 'prompt') return;
    const trimmed = promptValue.trim();
    if (dialog.opts.required !== false && !trimmed) {
      setPromptError('Please enter a short reason to continue.');
      return;
    }
    const submitFn = dialog.opts.onSubmit;
    close();
    setTimeout(() => {
      Promise.resolve(submitFn(trimmed)).catch(() => {});
    }, 20);
  };

  return (
    <AppDialogContext.Provider value={value}>
      {children}

      {/* Floating Top Toast */}
      {toast ? (
        <View
          pointerEvents="box-none"
          style={[styles.toastWrap, { top: Math.max(insets.top, 10) + 10 }]}
        >
          <View
            style={[
              styles.toastCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderLeftColor: TONE_COLORS[toast.tone].solid,
              },
            ]}
          >
            {renderToneIcon(toast.tone, 18)}
            <Text style={[styles.toastText, { color: colors.text }]} numberOfLines={2}>
              {toast.message}
            </Text>
            <TouchableOpacity onPress={() => setToast(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <X size={16} color={colors.textSubtle} />
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* Unified Modal Dialog */}
      <Modal
        visible={!!dialog}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={close}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.overlay}
        >
          <Animated.View style={[styles.backdrop, { opacity: opacityAnim }]}>
            <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={close} />
          </Animated.View>

          {dialog ? (
            <Animated.View
              style={[
                styles.dialogCard,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  opacity: opacityAnim,
                  transform: [{ scale: scaleAnim }],
                },
              ]}
            >
              <View style={[styles.iconBadge, { backgroundColor: palette.bg, borderColor: palette.border }]}>
                {renderToneIcon(tone, 24)}
              </View>

              <Text style={[styles.title, { color: colors.text }]}>{dialog.opts.title}</Text>
              {dialog.opts.message ? (
                <Text style={[styles.message, { color: colors.textMuted }]}>{dialog.opts.message}</Text>
              ) : null}

              {dialog.kind === 'prompt' ? (
                <View style={styles.promptWrap}>
                  {dialog.opts.chips && dialog.opts.chips.length > 0 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.chipsRow}
                    >
                      {dialog.opts.chips.map((chip) => {
                        const selected = promptValue.trim() === chip;
                        return (
                          <TouchableOpacity
                            key={chip}
                            onPress={() => {
                              setPromptValue(chip);
                              setPromptError('');
                            }}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: selected ? palette.solid : colors.surfaceAlt,
                                borderColor: selected ? palette.solid : colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                { color: selected ? '#FFFFFF' : colors.text },
                              ]}
                            >
                              {chip}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  ) : null}

                  {dialog.opts.label ? (
                    <Text style={[styles.label, { color: colors.textSubtle }]}>{dialog.opts.label}</Text>
                  ) : null}
                  <TextInput
                    value={promptValue}
                    onChangeText={(txt) => {
                      setPromptValue(txt);
                      if (promptError) setPromptError('');
                    }}
                    placeholder={dialog.opts.placeholder || 'Enter a reason...'}
                    placeholderTextColor={colors.textSubtle}
                    multiline
                    numberOfLines={3}
                    maxLength={400}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.surfaceAlt,
                        borderColor: promptError ? '#E11D48' : colors.border,
                        color: colors.text,
                      },
                    ]}
                  />
                  {promptError ? <Text style={styles.errorText}>{promptError}</Text> : null}

                  <View style={styles.btnRow}>
                    <TouchableOpacity
                      onPress={close}
                      style={[styles.btn, styles.btnOutline, { borderColor: colors.border, backgroundColor: colors.surface }]}
                    >
                      <Text style={[styles.btnText, { color: colors.text }]} numberOfLines={1}>
                        {dialog.opts.cancelText || 'Cancel'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={handlePromptSubmit}
                      style={[styles.btn, { backgroundColor: palette.solid }]}
                    >
                      <Text style={[styles.btnText, { color: '#FFFFFF' }]} numberOfLines={1}>
                        {dialog.opts.confirmText || 'Confirm'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : dialog.kind === 'confirm' && dialog.opts.actions && dialog.opts.actions.length > 0 ? (
                <View style={styles.actionStack}>
                  {dialog.opts.actions.map((act) => {
                    const isOutline = act.tone === 'outline';
                    const aColor = act.tone && act.tone !== 'outline' ? TONE_COLORS[act.tone].solid : colors.primary;
                    return (
                      <TouchableOpacity
                        key={act.text}
                        onPress={() => handleActionPress(act.onPress)}
                        style={[
                          styles.stackBtn,
                          isOutline
                            ? { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }
                            : { backgroundColor: aColor },
                        ]}
                      >
                        <Text
                          style={[styles.btnText, { color: isOutline ? colors.text : '#FFFFFF' }]}
                          numberOfLines={1}
                        >
                          {act.text}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity
                    onPress={close}
                    style={[styles.stackBtn, { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border }]}
                  >
                    <Text style={[styles.btnText, { color: colors.textMuted }]} numberOfLines={1}>
                      {dialog.opts.cancelText || 'Cancel'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : dialog.kind === 'confirm' ? (
                <View style={styles.btnRow}>
                  <TouchableOpacity
                    onPress={close}
                    style={[styles.btn, styles.btnOutline, { borderColor: colors.border, backgroundColor: colors.surface }]}
                  >
                    <Text style={[styles.btnText, { color: colors.text }]} numberOfLines={1}>
                      {dialog.opts.cancelText || 'Cancel'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleActionPress(dialog.opts.onConfirm)}
                    style={[styles.btn, { backgroundColor: palette.solid }]}
                  >
                    <Text style={[styles.btnText, { color: '#FFFFFF' }]} numberOfLines={1}>
                      {dialog.opts.confirmText || 'Confirm'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => handleActionPress(dialog.opts.onPress)}
                  style={[styles.stackBtn, { backgroundColor: palette.solid, marginTop: 18 }]}
                >
                  <Text style={[styles.btnText, { color: '#FFFFFF' }]} numberOfLines={1}>
                    {dialog.opts.buttonText || 'OK'}
                  </Text>
                </TouchableOpacity>
              )}
            </Animated.View>
          ) : null}
        </KeyboardAvoidingView>
      </Modal>
    </AppDialogContext.Provider>
  );
};

export const useAppDialog = (): AppDialogContextValue => {
  const ctx = useContext(AppDialogContext);
  if (!ctx) {
    throw new Error('useAppDialog must be used inside AppDialogProvider');
  }
  return ctx;
};

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2, 6, 23, 0.65)',
  },
  dialogCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
  },
  iconBadge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 17, fontWeight: '900', textAlign: 'center', letterSpacing: -0.2 },
  message: { fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 6 },
  promptWrap: { width: '100%', marginTop: 16, gap: 10 },
  chipsRow: { gap: 8, paddingVertical: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  chipText: { fontSize: 11, fontWeight: '700' },
  label: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    minHeight: 74,
    textAlignVertical: 'top',
  },
  errorText: { fontSize: 11, fontWeight: '700', color: '#E11D48' },
  btnRow: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 14 },
  btn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  btnOutline: { borderWidth: 1 },
  actionStack: { width: '100%', gap: 8, marginTop: 18 },
  stackBtn: {
    width: '100%',
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  btnText: { fontSize: 13, fontWeight: '800' },
  toastWrap: { position: 'absolute', left: 16, right: 16, zIndex: 999, alignItems: 'center' },
  toastCard: {
    width: '100%',
    maxWidth: 420,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  toastText: { flex: 1, fontSize: 12, fontWeight: '700', lineHeight: 17 },
});
