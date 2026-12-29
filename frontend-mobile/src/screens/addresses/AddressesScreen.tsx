import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { addressService } from '../../services/orderService';
import { DeliveryAddress } from '../../types';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { useAppDialog } from '../../components/AppDialogProvider';

export const AddressesScreen: React.FC = () => {
  const { colors } = useTheme();
  const { showConfirm, showToast } = useAppDialog();
  const [list, setList] = useState<DeliveryAddress[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<DeliveryAddress>({
    label: 'Home',
    fullName: '',
    phone: '',
    street: '',
    city: '',
    state: '',
    pincode: '',
  });

  const load = () => {
    addressService.getAddresses().then(setList).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const saveAddress = async () => {
    if (!form.fullName || !form.phone || !form.street || !form.city || !form.state || !form.pincode) {
      showToast('Please fill all required address fields.', 'warning');
      return;
    }
    setSaving(true);
    try {
      await addressService.addAddress({ ...form, default: list.length === 0 });
      setShowForm(false);
      setForm({ label: 'Home', fullName: '', phone: '', street: '', city: '', state: '', pincode: '' });
      load();
      showToast('Delivery address saved.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Unable to save address.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const remove = (id: number) => {
    showConfirm({
      title: 'Delete Address',
      message: 'Remove this saved delivery address?',
      tone: 'danger',
      confirmText: 'Delete',
      onConfirm: async () => {
        try {
          await addressService.deleteAddress(id);
          load();
          showToast('Address removed.', 'info');
        } catch (err: any) {
          showToast(err?.message || 'Unable to delete address.', 'danger');
        }
      },
    });
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll}>
      {list.map((addr) => (
        <View key={addr.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.row}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>
              {addr.label} • {addr.fullName}
            </Text>
            {addr.id ? (
              <TouchableOpacity onPress={() => remove(addr.id!)}>
                <Trash2 size={16} color={colors.danger} />
              </TouchableOpacity>
            ) : null}
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            {addr.street}, {addr.city}, {addr.state} - {addr.pincode}
          </Text>
          <Text style={{ color: colors.textSubtle, fontSize: 12 }}>Phone: {addr.phone}</Text>
        </View>
      ))}

      {showForm ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Input label="Label" value={form.label} onChangeText={(v) => setForm({ ...form, label: v })} />
          <Input label="Full Name" value={form.fullName} onChangeText={(v) => setForm({ ...form, fullName: v })} />
          <Input label="Phone" value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} keyboardType="phone-pad" />
          <Input label="Street Address" value={form.street} onChangeText={(v) => setForm({ ...form, street: v })} />
          <Input label="City" value={form.city} onChangeText={(v) => setForm({ ...form, city: v })} />
          <Input label="State" value={form.state} onChangeText={(v) => setForm({ ...form, state: v })} />
          <Input label="Pincode" value={form.pincode} onChangeText={(v) => setForm({ ...form, pincode: v })} keyboardType="number-pad" />
          <Button title="Save Address" onPress={saveAddress} loading={saving} />
          <Button title="Cancel" onPress={() => setShowForm(false)} variant="secondary" />
        </View>
      ) : (
        <Button title="Add New Address" onPress={() => setShowForm(true)} />
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 14, gap: 12 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
