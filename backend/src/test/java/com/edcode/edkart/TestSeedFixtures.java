package com.edcode.edkart;

import com.edcode.edkart.entity.*;
import com.edcode.edkart.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Component
@Profile("test")
@Order(10)
public class TestSeedFixtures implements CommandLineRunner {

    @Autowired private UserRepository userRepository;
    @Autowired private SellerProfileRepository sellerProfileRepository;
    @Autowired private CartRepository cartRepository;
    @Autowired private DeliveryAddressRepository deliveryAddressRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private ProductDiscountRepository productDiscountRepository;
    @Autowired private CouponRepository couponRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    @Value("${edkart.seed.demo-user-password:TestUserPass#987}")
    private String rawUserPassword;

    @Value("${edkart.seed.demo-admin-password:TestAdminPass#987}")
    private String rawAdminPassword;

    @Override
    @Transactional
    public void run(String... args) {
        if (userRepository.count() == 0) {
            String userPass = passwordEncoder.encode(rawUserPassword);
            String adminPass = passwordEncoder.encode(rawAdminPassword);

            User admin = new User(null, "admin@example.com", "Store Operations Admin", adminPass, "ADMIN", "+91 98765 00001", "HQ Tower", "Bangalore", "Karnataka", "560100", LocalDateTime.now());
            admin.setEmailVerified(true);
            userRepository.save(admin);

            for (int i = 1; i <= 5; i++) {
                User customer = new User(null, "user" + i + "@example.com", "User " + i, userPass, "USER", "+91 98765 4321" + i, "Tech Street " + i, "Bangalore", "Karnataka", "560100", LocalDateTime.now());
                customer.setEmailVerified(true);
                User saved = userRepository.save(customer);
                cartRepository.save(new Cart(saved));

                DeliveryAddress addr = new DeliveryAddress();
                addr.setUser(saved);
                addr.setLabel("Home");
                addr.setFullName(saved.getFullName());
                addr.setPhone(saved.getPhone());
                addr.setStreet(saved.getStreet());
                addr.setCity(saved.getCity());
                addr.setState(saved.getState());
                addr.setPincode(saved.getPincode());
                addr.setDefault(true);
                deliveryAddressRepository.save(addr);
            }

            createSeller("seller@example.com", "Seller Demo", "EdKart Verified Merchant", userPass);
            createSeller("seller.apple@example.com", "Apple Store Manager", "Apple Authorized Store", userPass);
            createSeller("seller.samsung@example.com", "Samsung Flagship Rep", "Samsung Official Store", userPass);
            createSeller("seller.sony@example.com", "Sony India Manager", "Sony Official Store", userPass);
        }

        if (productRepository.count() == 0) {
            SellerProfile apple = sellerProfileRepository.findAll().stream()
                    .filter(s -> s.getBusinessName().contains("Apple")).findFirst().orElse(null);
            SellerProfile samsung = sellerProfileRepository.findAll().stream()
                    .filter(s -> s.getBusinessName().contains("Samsung")).findFirst().orElse(null);
            SellerProfile sony = sellerProfileRepository.findAll().stream()
                    .filter(s -> s.getBusinessName().contains("Sony")).findFirst().orElse(null);
            SellerProfile merchant = sellerProfileRepository.findAll().stream()
                    .filter(s -> s.getBusinessName().contains("Verified")).findFirst().orElse(apple);

            saveTestProduct("Apple iPhone 16 Pro Max", 144900.0, 118500.0, "Apple Authorized Store", "Apple", "Smartphones", "Flagship 5G", "Flagship smartphone.", "A18 Pro, 256GB", 24, 4.8, 186, apple, false);
            saveTestProduct("Samsung Galaxy S24 Ultra", 129999.0, 105000.0, "Samsung Official Store", "Samsung", "Electronics", "Smart Devices", "Flagship Android device.", "Snapdragon 8 Gen 3, 512GB", 20, 4.7, 140, samsung, false);
            saveTestProduct("Developer Laptop Pro 14", 62990.0, 50000.0, "EdKart Verified Merchant", "Lenovo", "Laptops", "Developer Laptops", "Developer laptop.", "16GB RAM, 512GB SSD", 18, 4.6, 80, merchant, false);
            saveTestProduct("Sony WH-1000XM5", 29990.0, 22000.0, "Sony Official Store", "Sony", "Headphones", "ANC Wireless", "Noise cancelling headphones.", "Bluetooth 5.2, 30h battery", 40, 4.8, 210, sony, true);
            saveTestProduct("Galaxy Smartwatch 7", 29990.0, 21000.0, "Samsung Official Store", "Samsung", "Smartwatches", "Fitness Wearables", "AMOLED fitness watch.", "AMOLED, GPS", 22, 4.5, 65, samsung, false);
            saveTestProduct("Sony Mirrorless Camera", 214990.0, 175000.0, "Sony Official Store", "Sony", "Cameras", "Mirrorless", "Full-frame camera.", "33MP CMOS, 4K60", 12, 4.9, 55, sony, true);
            saveTestProduct("Esports Gaming Mouse", 5990.0, 4000.0, "EdKart Verified Merchant", "Razer", "Gaming Accessories", "Gaming Mice", "Lightweight esports mouse.", "30K DPI, Wireless", 35, 4.7, 90, merchant, false);
            saveTestProduct("Master MX Mouse", 8995.0, 6200.0, "EdKart Verified Merchant", "Logitech", "Computer Accessories", "Productivity Mice", "Ergonomic mouse.", "8000 DPI, USB-C", 30, 4.8, 120, merchant, false);
            saveTestProduct("Cordless Vacuum Cleaner", 48900.0, 38000.0, "EdKart Verified Merchant", "Dyson", "Home Appliances", "Cleaning", "Laser dust detection.", "60m runtime", 15, 4.6, 45, merchant, false);
            saveTestProduct("Merino Blend Sweater", 2499.0, 1400.0, "EdKart Verified Merchant", "Allen Solly", "Fashion", "Knitwear", "All-weather knit sweater.", "Cotton Merino Blend", 100, 4.4, 88, merchant, false);
            saveTestProduct("Running Shoes 41", 11895.0, 8200.0, "EdKart Verified Merchant", "Nike", "Footwear", "Running", "Cushioned running shoes.", "ReactX Foam", 50, 4.6, 75, merchant, false);
            saveTestProduct("Distributed Systems Book", 3499.0, 2100.0, "EdKart Verified Merchant", "O'Reilly", "Books", "Engineering", "Systems architecture book.", "Paperback, 616 pages", 60, 4.9, 310, merchant, false);
            saveTestProduct("Digital Air Fryer", 11999.0, 8500.0, "EdKart Verified Merchant", "Philips", "Home & Kitchen", "Kitchen Appliances", "Oil-free cooking.", "4.1L Rapid Air", 25, 4.5, 95, merchant, false);
        }

        if (couponRepository.count() == 0) {
            createCoupon("EDKART10", "10% platform welcome discount", 10.0);
            createCoupon("SUPER20", "20% platform promotional discount", 20.0);
        }
    }

    private void createSeller(String email, String fullName, String businessName, String encodedPass) {
        User user = new User(null, email, fullName, encodedPass, "SELLER", "+91 98765 00010", "Seller Hub, Bangalore", "Bangalore", "Karnataka", "560100", LocalDateTime.now());
        user.setEmailVerified(true);
        User saved = userRepository.save(user);
        sellerProfileRepository.save(new SellerProfile(saved, businessName, "Test merchant store", email, "+91 98765 00010", "Seller Hub"));
    }

    private void saveTestProduct(
            String name, Double price, Double costPrice, String seller, String brand,
            String category, String subcategory, String desc, String specs,
            Integer stock, Double rating, Integer reviews, SellerProfile sellerProfile, boolean discounted
    ) {
        Product p = new Product();
        p.setName(name);
        p.setPrice(price);
        p.setCostPrice(costPrice);
        p.setSeller(seller);
        p.setBrand(brand);
        p.setCategory(category);
        p.setSubcategory(subcategory);
        p.setDescription(desc);
        p.setSpecifications(specs);
        p.setStock(stock);
        p.setRating(rating);
        p.setNumOfReviews(reviews);
        p.setSellerProfile(sellerProfile);
        p.setStatus("ACTIVE");
        p.setImages(List.of(
                new ProductImage("/assets/products/sample_1.jpg", p),
                new ProductImage("/assets/products/sample_2.jpg", p),
                new ProductImage("/assets/products/sample_3.jpg", p)
        ));
        Product saved = productRepository.save(p);

        if (discounted && sellerProfile != null) {
            ProductDiscount d = new ProductDiscount();
            d.setSeller(sellerProfile);
            d.setProduct(saved);
            d.setName("Test Promo");
            d.setDiscountType("PERCENTAGE");
            d.setDiscountValue(15.0);
            d.setStartDate(LocalDateTime.now().minusDays(1));
            d.setEndDate(LocalDateTime.now().plusDays(14));
            d.setActive(true);
            productDiscountRepository.save(d);
        }
    }

    private void createCoupon(String code, String desc, Double pct) {
        Coupon c = new Coupon();
        c.setCode(code);
        c.setDescription(desc);
        c.setDiscountType("PERCENTAGE");
        c.setDiscountValue(pct);
        c.setMinOrderAmount(0.0);
        c.setStartDate(LocalDateTime.now().minusDays(1));
        c.setEndDate(LocalDateTime.now().plusYears(1));
        c.setActive(true);
        couponRepository.save(c);
    }
}
