package com.edcode.edkart.services;

import com.edcode.edkart.dto.AuthResponse;
import com.edcode.edkart.dto.LoginRequest;
import com.edcode.edkart.dto.RegisterRequest;
import com.edcode.edkart.dto.UserDto;
import com.edcode.edkart.entity.Cart;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.CartRepository;
import com.edcode.edkart.repository.SellerProfileRepository;
import com.edcode.edkart.repository.UserRepository;
import com.edcode.edkart.security.JwtUtil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
public class AuthService {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private SellerProfileRepository sellerProfileRepository;

    @Autowired
    private CartRepository cartRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    public AuthResponse login(LoginRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("Invalid email or password"));

        if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            throw new RuntimeException("Invalid email or password");
        }

        String token = jwtUtil.generateToken(user);
        return new AuthResponse(true, token, convertToDto(user));
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            throw new RuntimeException("Email is already registered");
        }

        String role = request.getRole() != null ? request.getRole().trim().toUpperCase() : "USER";
        if (!role.equals("USER") && !role.equals("SELLER")) {
            role = "USER";
        }

        User user = new User();
        user.setEmail(email);
        user.setFullName(request.getFullName().trim());
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRole(role);
        user.setPhone(request.getPhone());
        user.setStreet(request.getStreet());
        user.setCity(request.getCity());
        user.setState(request.getState());
        user.setPincode(request.getPincode());
        user.setCreatedAt(LocalDateTime.now());

        User savedUser = userRepository.save(user);

        if ("SELLER".equals(role)) {
            SellerProfile profile = new SellerProfile();
            profile.setUser(savedUser);
            profile.setBusinessName(request.getBusinessName() != null && !request.getBusinessName().isBlank()
                    ? request.getBusinessName().trim()
                    : savedUser.getFullName() + "'s Store");
            profile.setBusinessDescription(request.getBusinessDescription() != null ? request.getBusinessDescription() : "EdKart Verified Seller");
            profile.setBusinessEmail(request.getBusinessEmail() != null ? request.getBusinessEmail() : savedUser.getEmail());
            profile.setBusinessPhone(request.getBusinessPhone() != null ? request.getBusinessPhone() : savedUser.getPhone());
            profile.setBusinessAddress(request.getBusinessAddress() != null ? request.getBusinessAddress() : savedUser.getStreet());
            profile.setVerificationStatus("VERIFIED");
            profile.setCreatedAt(LocalDateTime.now());
            sellerProfileRepository.save(profile);
            savedUser.setSellerProfile(profile);
        } else {
            Cart cart = new Cart(savedUser);
            cartRepository.save(cart);
            savedUser.setCart(cart);
        }

        String token = jwtUtil.generateToken(savedUser);
        return new AuthResponse(true, token, convertToDto(savedUser));
    }

    public UserDto getCurrentUser(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));
        return convertToDto(user);
    }

    public UserDto convertToDto(User user) {
        Long sellerId = user.getSellerProfile() != null ? user.getSellerProfile().getId() : null;
        String businessName = user.getSellerProfile() != null ? user.getSellerProfile().getBusinessName() : null;

        return new UserDto(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRole(),
                user.getPhone(),
                user.getStreet(),
                user.getCity(),
                user.getState(),
                user.getPincode(),
                sellerId,
                businessName
        );
    }
}
