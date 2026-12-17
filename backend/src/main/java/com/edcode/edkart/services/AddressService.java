package com.edcode.edkart.services;

import com.edcode.edkart.dto.DeliveryAddressDto;
import com.edcode.edkart.entity.DeliveryAddress;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.DeliveryAddressRepository;
import com.edcode.edkart.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class AddressService {

    @Autowired
    private DeliveryAddressRepository addressRepository;

    @Autowired
    private UserRepository userRepository;

    @Transactional
    public List<DeliveryAddressDto> getUserAddresses(Long userId) {
        List<DeliveryAddress> list = addressRepository.findByUserIdOrderByIsDefaultDescUpdatedAtDesc(userId);
        if (list.isEmpty()) {
            User user = userRepository.findById(userId).orElse(null);
            if (user != null && user.getStreet() != null && !user.getStreet().isBlank()
                    && user.getCity() != null && !user.getCity().isBlank()) {
                DeliveryAddress initial = new DeliveryAddress();
                initial.setUser(user);
                initial.setLabel("Home");
                initial.setFullName(user.getFullName());
                initial.setPhone(user.getPhone() != null ? user.getPhone() : "");
                initial.setStreet(user.getStreet());
                initial.setCity(user.getCity());
                initial.setState(user.getState() != null ? user.getState() : "");
                initial.setPincode(user.getPincode() != null ? user.getPincode() : "");
                initial.setDefault(true);
                list = List.of(addressRepository.save(initial));
            }
        }
        return list.stream().map(this::toDto).collect(Collectors.toList());
    }

    @Transactional
    public DeliveryAddressDto addAddress(Long userId, DeliveryAddressDto dto) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));

        boolean shouldBeDefault = dto.isDefault() || addressRepository.countByUserId(userId) == 0;
        if (shouldBeDefault) {
            clearExistingDefaults(userId);
        }

        DeliveryAddress entity = new DeliveryAddress();
        entity.setUser(user);
        applyDto(entity, dto);
        entity.setDefault(shouldBeDefault);
        entity.setCreatedAt(LocalDateTime.now());
        entity.setUpdatedAt(LocalDateTime.now());

        DeliveryAddress saved = addressRepository.save(entity);
        if (shouldBeDefault) {
            syncPrimaryUserAddress(user, saved);
        }
        return toDto(saved);
    }

    @Transactional
    public DeliveryAddressDto updateAddress(Long userId, Long addressId, DeliveryAddressDto dto) {
        DeliveryAddress entity = addressRepository.findByIdAndUserId(addressId, userId)
                .orElseThrow(() -> new RuntimeException("Delivery address not found"));

        if (dto.isDefault() && !entity.isDefault()) {
            clearExistingDefaults(userId);
            entity.setDefault(true);
        }
        applyDto(entity, dto);
        entity.setUpdatedAt(LocalDateTime.now());

        DeliveryAddress saved = addressRepository.save(entity);
        if (saved.isDefault()) {
            syncPrimaryUserAddress(saved.getUser(), saved);
        }
        return toDto(saved);
    }

    @Transactional
    public void deleteAddress(Long userId, Long addressId) {
        DeliveryAddress entity = addressRepository.findByIdAndUserId(addressId, userId)
                .orElseThrow(() -> new RuntimeException("Delivery address not found"));
        boolean wasDefault = entity.isDefault();
        addressRepository.delete(entity);

        if (wasDefault) {
            List<DeliveryAddress> remaining = addressRepository.findByUserIdOrderByIsDefaultDescUpdatedAtDesc(userId);
            if (!remaining.isEmpty()) {
                DeliveryAddress nextDefault = remaining.get(0);
                nextDefault.setDefault(true);
                addressRepository.save(nextDefault);
                syncPrimaryUserAddress(nextDefault.getUser(), nextDefault);
            }
        }
    }

    @Transactional
    public DeliveryAddressDto setDefaultAddress(Long userId, Long addressId) {
        DeliveryAddress entity = addressRepository.findByIdAndUserId(addressId, userId)
                .orElseThrow(() -> new RuntimeException("Delivery address not found"));
        clearExistingDefaults(userId);
        entity.setDefault(true);
        entity.setUpdatedAt(LocalDateTime.now());
        DeliveryAddress saved = addressRepository.save(entity);
        syncPrimaryUserAddress(saved.getUser(), saved);
        return toDto(saved);
    }

    private void clearExistingDefaults(Long userId) {
        List<DeliveryAddress> existing = addressRepository.findByUserIdOrderByIsDefaultDescUpdatedAtDesc(userId);
        for (DeliveryAddress addr : existing) {
            if (addr.isDefault()) {
                addr.setDefault(false);
                addressRepository.save(addr);
            }
        }
    }

    private void syncPrimaryUserAddress(User user, DeliveryAddress addr) {
        user.setPhone(addr.getPhone());
        user.setStreet(addr.getStreet());
        user.setCity(addr.getCity());
        user.setState(addr.getState());
        user.setPincode(addr.getPincode());
        userRepository.save(user);
    }

    private void applyDto(DeliveryAddress entity, DeliveryAddressDto dto) {
        entity.setLabel(dto.getLabel() != null && !dto.getLabel().isBlank() ? dto.getLabel().trim() : "Home");
        entity.setFullName(dto.getFullName().trim());
        entity.setPhone(dto.getPhone().trim());
        entity.setStreet(dto.getStreet().trim());
        entity.setLandmark(dto.getLandmark() != null ? dto.getLandmark().trim() : "");
        entity.setCity(dto.getCity().trim());
        entity.setState(dto.getState().trim());
        entity.setPincode(dto.getPincode().trim());
    }

    private DeliveryAddressDto toDto(DeliveryAddress entity) {
        DeliveryAddressDto dto = new DeliveryAddressDto();
        dto.setId(entity.getId());
        dto.setLabel(entity.getLabel());
        dto.setFullName(entity.getFullName());
        dto.setPhone(entity.getPhone());
        dto.setStreet(entity.getStreet());
        dto.setLandmark(entity.getLandmark());
        dto.setCity(entity.getCity());
        dto.setState(entity.getState());
        dto.setPincode(entity.getPincode());
        dto.setDefault(entity.isDefault());
        return dto;
    }
}
