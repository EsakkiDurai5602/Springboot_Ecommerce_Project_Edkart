package com.edcode.edkart.seed;

import com.edcode.edkart.entity.Cart;
import com.edcode.edkart.entity.DeliveryAddress;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.CartRepository;
import com.edcode.edkart.repository.DeliveryAddressRepository;
import com.edcode.edkart.repository.SellerProfileRepository;
import com.edcode.edkart.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Component
@Order(1)
public class UserSeeder implements CommandLineRunner {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private SellerProfileRepository sellerProfileRepository;

    @Autowired
    private CartRepository cartRepository;

    @Autowired
    private DeliveryAddressRepository deliveryAddressRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) throws Exception {
        String defaultPassword = passwordEncoder.encode("Password@123");
        if (userRepository.count() == 0) {
            String adminPassword = passwordEncoder.encode("Admin@123");

            // 1. Admin
            User admin = new User(null, "esakkidurai5600@gmail.com", "Store Operations Admin", adminPassword, "ADMIN", "+91 98765 00001", "Level 5, HQ Cyber Tower", "Bangalore", "Karnataka", "560100", LocalDateTime.now());
            admin.setEmailVerified(true);
            userRepository.save(admin);

            // 2. Customers (Gmail + aliases routed to esakkidurai5600@gmail.com for SES testing)
            List<User> customers = List.of(
                    new User(null, "esakkidurai5600+user1@gmail.com", "User 1", defaultPassword, "USER", "+91 98765 43210", "42 Silicon Boulevard", "Bangalore", "Karnataka", "560100", LocalDateTime.now()),
                    new User(null, "esakkidurai5600+user2@gmail.com", "User 2", defaultPassword, "USER", "+91 98765 43211", "78 Ocean Drive", "Mumbai", "Maharashtra", "400001", LocalDateTime.now()),
                    new User(null, "esakkidurai5600+user3@gmail.com", "User 3", defaultPassword, "USER", "+91 98765 43212", "15 Tech Residency", "Hyderabad", "Telangana", "500081", LocalDateTime.now()),
                    new User(null, "esakkidurai5600+user4@gmail.com", "User 4", defaultPassword, "USER", "+91 98765 43213", "88 Gamers Arena", "Delhi", "Delhi", "110001", LocalDateTime.now()),
                    new User(null, "esakkidurai5600+user5@gmail.com", "User 5", defaultPassword, "USER", "+91 98765 43214", "10 Green Park Lane", "Chennai", "Tamil Nadu", "600001", LocalDateTime.now())
            );

            for (User customer : customers) {
                customer.setEmailVerified(true);
                User saved = userRepository.save(customer);
                Cart cart = new Cart(saved);
                cartRepository.save(cart);

                DeliveryAddress defaultAddress = new DeliveryAddress();
                defaultAddress.setUser(saved);
                defaultAddress.setLabel("Home");
                defaultAddress.setFullName(saved.getFullName());
                defaultAddress.setPhone(saved.getPhone());
                defaultAddress.setStreet(saved.getStreet());
                defaultAddress.setCity(saved.getCity());
                defaultAddress.setState(saved.getState());
                defaultAddress.setPincode(saved.getPincode());
                defaultAddress.setDefault(true);
                deliveryAddressRepository.save(defaultAddress);
            }

            // 3. Demo Sellers
            createSeller("esakkidurai5600+seller@gmail.com", "Seller Demo", "EdKart Verified Merchant", "Flagship consumer electronics and accessories", "+91 98765 00010", "Block A, E-Commerce Hub, Bangalore", defaultPassword);
            createSeller("esakkidurai5600+seller.apple@gmail.com", "Apple Store Manager", "Apple Authorized Store", "Authorized Apple retail & enterprise hardware distributor", "+91 98765 00011", "Infinity Mall, Bandra, Mumbai", defaultPassword);
            createSeller("esakkidurai5600+seller.samsung@gmail.com", "Samsung Flagship Rep", "Samsung Official Store", "Direct factory supply of Galaxy series & Neo QLED displays", "+91 98765 00012", "Cyber Hub, Gurgaon, Haryana", defaultPassword);
            createSeller("esakkidurai5600+seller.google@gmail.com", "Google Devices Head", "Google Authorized Store", "Pixel phones, Nest smart home devices and accessories", "+91 98765 00013", "RMZ Infinity, Old Madras Rd, Bangalore", defaultPassword);
            createSeller("esakkidurai5600+seller.oneplus@gmail.com", "OnePlus Retail Lead", "OnePlus Official", "Never Settle flagship smartphones, Nord series & audio", "+91 98765 00014", "Brigade Road, Bangalore", defaultPassword);
            createSeller("esakkidurai5600+seller.dell@gmail.com", "Dell Commercial Rep", "Dell Official Store", "High-performance XPS laptops, Alienware rigs and monitors", "+91 98765 00015", "HITEC City, Hyderabad", defaultPassword);
            createSeller("esakkidurai5600+seller.sony@gmail.com", "Sony India Manager", "Sony Official Store", "PlayStation consoles, Bravia XR screens & WH series audio", "+91 98765 00016", "Connaught Place, New Delhi", defaultPassword);
            createSeller("esakkidurai5600+seller.logitech@gmail.com", "Logitech Peripherals", "Logitech Store", "MX Master workstation mice, mechanical keyboards and webcams", "+91 98765 00017", "Salt Lake Sector V, Kolkata", defaultPassword);
            createSeller("esakkidurai5600+seller.razer@gmail.com", "Razer Gaming Pro", "Razer Authorized Store", "Chroma RGB esports gear, DeathAdder mice and gaming laptops", "+91 98765 00018", "Indiranagar, Bangalore", defaultPassword);

            System.out.println(">>> Initialized Users, Customers with Carts, Addresses, and Verified Sellers successfully.");
        } else {
            migrateLegacySeededUsers();
        }
        ensureNumberedSellers(defaultPassword);
    }

    /**
     * Migrates pre-existing seeded accounts (e.g. from an existing Docker volume)
     * to the esakkidurai5600+<alias>@gmail.com format while keeping their existing passwords/IDs intact.
     */
    private void migrateLegacySeededUsers() {
        migrateEmailAndName("admin@edkart.com", "esakkidurai5600@gmail.com", null);
        migrateEmailAndName("esakkidurai5600+admin@gmail.com", "esakkidurai5600@gmail.com", null);
        migrateEmailAndName("esakki@gmail.com", "esakkidurai5600+user1@gmail.com", "User 1");
        migrateEmailAndName("alex.turner@gmail.com", "esakkidurai5600+user2@gmail.com", "User 2");
        migrateEmailAndName("priya.sharma@gmail.com", "esakkidurai5600+user3@gmail.com", "User 3");
        migrateEmailAndName("rohit.verma@gmail.com", "esakkidurai5600+user4@gmail.com", "User 4");
        migrateEmailAndName("user@edkart.com", "esakkidurai5600+user5@gmail.com", "User 5");

        migrateEmailAndName("seller@edkart.com", "esakkidurai5600+seller@gmail.com", null);
        migrateEmailAndName("seller.apple@edkart.com", "esakkidurai5600+seller.apple@gmail.com", null);
        migrateEmailAndName("seller.samsung@edkart.com", "esakkidurai5600+seller.samsung@gmail.com", null);
        migrateEmailAndName("seller.google@edkart.com", "esakkidurai5600+seller.google@gmail.com", null);
        migrateEmailAndName("seller.oneplus@edkart.com", "esakkidurai5600+seller.oneplus@gmail.com", null);
        migrateEmailAndName("seller.dell@edkart.com", "esakkidurai5600+seller.dell@gmail.com", null);
        migrateEmailAndName("seller.sony@edkart.com", "esakkidurai5600+seller.sony@gmail.com", null);
        migrateEmailAndName("seller.logitech@edkart.com", "esakkidurai5600+seller.logitech@gmail.com", null);
        migrateEmailAndName("seller.razer@edkart.com", "esakkidurai5600+seller.razer@gmail.com", null);
    }

    private void migrateEmailAndName(String oldEmail, String newEmail, String newFullName) {
        if (userRepository.existsByEmail(newEmail)) {
            return;
        }
        userRepository.findByEmail(oldEmail).ifPresent(user -> {
            user.setEmail(newEmail);
            if (newFullName != null) {
                user.setFullName(newFullName);
            }
            if (user.getEmailVerified() == null) {
                user.setEmailVerified(true);
            }
            userRepository.save(user);

            if (user.getSellerProfile() != null) {
                SellerProfile profile = user.getSellerProfile();
                if (oldEmail.equalsIgnoreCase(profile.getBusinessEmail())) {
                    profile.setBusinessEmail(newEmail);
                    sellerProfileRepository.save(profile);
                }
            }
        });
    }

    private void createSeller(String email, String fullName, String businessName, String description, String phone, String address, String encodedPassword) {
        User user = new User(null, email, fullName, encodedPassword, "SELLER", phone, address, "Bangalore", "Karnataka", "560100", LocalDateTime.now());
        user.setEmailVerified(true);
        User savedUser = userRepository.save(user);

        SellerProfile profile = new SellerProfile(
                savedUser,
                businessName,
                description,
                email,
                phone,
                address
        );
        sellerProfileRepository.save(profile);
    }

    private void ensureNumberedSellers(String encodedPassword) {
        for (int sellerNumber = 1; sellerNumber <= 10; sellerNumber++) {
            String email = "esakkidurai5600+seller" + sellerNumber + "@gmail.com";
            if (!userRepository.existsByEmail(email)) {
                createSeller(
                        email,
                        "Demo Seller " + sellerNumber,
                        "EdKart Demo Store " + sellerNumber,
                        "Seeded merchant account for marketplace and seller dashboard testing",
                        "+91 98765 001" + String.format("%02d", sellerNumber),
                        "EdKart Seller Hub " + sellerNumber + ", Bangalore",
                        encodedPassword
                );
            }
        }
    }
}
