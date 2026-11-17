package com.edcode.edkart.seed;

import com.edcode.edkart.entity.Cart;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.entity.User;
import com.edcode.edkart.repository.CartRepository;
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
    private PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) throws Exception {
        if (userRepository.count() == 0) {
            String defaultPassword = passwordEncoder.encode("Password@123");
            String adminPassword = passwordEncoder.encode("Admin@123");

            // 1. Admin
            User admin = new User(null, "admin@edkart.com", "Store Operations Admin", adminPassword, "ADMIN", "+91 98765 00001", "Level 5, HQ Cyber Tower", "Bangalore", "Karnataka", "560100", LocalDateTime.now());
            userRepository.save(admin);

            // 2. Customers
            List<User> customers = List.of(
                    new User(null, "esakki@gmail.com", "Esakki Durai", defaultPassword, "USER", "+91 98765 43210", "42 Silicon Boulevard", "Bangalore", "Karnataka", "560100", LocalDateTime.now()),
                    new User(null, "alex.turner@gmail.com", "Alex Turner", defaultPassword, "USER", "+91 98765 43211", "78 Ocean Drive", "Mumbai", "Maharashtra", "400001", LocalDateTime.now()),
                    new User(null, "priya.sharma@gmail.com", "Priya Sharma", defaultPassword, "USER", "+91 98765 43212", "15 Tech Residency", "Hyderabad", "Telangana", "500081", LocalDateTime.now()),
                    new User(null, "rohit.verma@gmail.com", "Rohit Verma", defaultPassword, "USER", "+91 98765 43213", "88 Gamers Arena", "Delhi", "Delhi", "110001", LocalDateTime.now()),
                    new User(null, "user@edkart.com", "Demo Customer", defaultPassword, "USER", "+91 98765 43214", "10 Green Park Lane", "Chennai", "Tamil Nadu", "600001", LocalDateTime.now())
            );

            for (User customer : customers) {
                User saved = userRepository.save(customer);
                Cart cart = new Cart(saved);
                cartRepository.save(cart);
            }

            // 3. Demo Sellers
            createSeller("seller@edkart.com", "Demo Seller", "EdKart Verified Merchant", "Flagship consumer electronics and accessories", "+91 98765 00010", "Block A, E-Commerce Hub, Bangalore", defaultPassword);
            createSeller("seller.apple@edkart.com", "Apple Store Manager", "Apple Authorized Store", "Authorized Apple retail & enterprise hardware distributor", "+91 98765 00011", "Infinity Mall, Bandra, Mumbai", defaultPassword);
            createSeller("seller.samsung@edkart.com", "Samsung Flagship Rep", "Samsung Official Store", "Direct factory supply of Galaxy series & Neo QLED displays", "+91 98765 00012", "Cyber Hub, Gurgaon, Haryana", defaultPassword);
            createSeller("seller.google@edkart.com", "Google Devices Head", "Google Authorized Store", "Pixel phones, Nest smart home devices and accessories", "+91 98765 00013", "RMZ Infinity, Old Madras Rd, Bangalore", defaultPassword);
            createSeller("seller.oneplus@edkart.com", "OnePlus Retail Lead", "OnePlus Official", "Never Settle flagship smartphones, Nord series & audio", "+91 98765 00014", "Brigade Road, Bangalore", defaultPassword);
            createSeller("seller.dell@edkart.com", "Dell Commercial Rep", "Dell Official Store", "High-performance XPS laptops, Alienware rigs and monitors", "+91 98765 00015", "HITEC City, Hyderabad", defaultPassword);
            createSeller("seller.sony@edkart.com", "Sony India Manager", "Sony Official Store", "PlayStation consoles, Bravia XR screens & WH series audio", "+91 98765 00016", "Connaught Place, New Delhi", defaultPassword);
            createSeller("seller.logitech@edkart.com", "Logitech Peripherals", "Logitech Store", "MX Master workstation mice, mechanical keyboards and webcams", "+91 98765 00017", "Salt Lake Sector V, Kolkata", defaultPassword);
            createSeller("seller.razer@edkart.com", "Razer Gaming Pro", "Razer Authorized Store", "Chroma RGB esports gear, DeathAdder mice and gaming laptops", "+91 98765 00018", "Indiranagar, Bangalore", defaultPassword);

            System.out.println(">>> Initialized Users, Customers with Carts, and Verified Sellers successfully.");
        }
    }

    private void createSeller(String email, String fullName, String businessName, String description, String phone, String address, String encodedPassword) {
        User user = new User(null, email, fullName, encodedPassword, "SELLER", phone, address, "Bangalore", "Karnataka", "560100", LocalDateTime.now());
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
}
