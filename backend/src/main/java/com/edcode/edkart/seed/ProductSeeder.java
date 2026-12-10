package com.edcode.edkart.seed;

import com.edcode.edkart.entity.Product;
import com.edcode.edkart.entity.ProductImage;
import com.edcode.edkart.entity.SellerProfile;
import com.edcode.edkart.repository.ProductRepository;
import com.edcode.edkart.repository.SellerProfileRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import javax.sql.DataSource;
import java.sql.Connection;
import java.time.LocalDateTime;
import java.util.*;

@Component
@Order(2)
public class ProductSeeder implements CommandLineRunner {

    private static final Logger logger = LoggerFactory.getLogger(ProductSeeder.class);

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private SellerProfileRepository sellerProfileRepository;

    @Autowired(required = false)
    private JdbcTemplate jdbcTemplate;

    @Autowired(required = false)
    private DataSource dataSource;

    private record SeedProductSpec(
            String name,
            Double price,
            Double costPrice,
            String sellerName,
            String description,
            String category,
            Integer stock,
            Double rating,
            List<String> images
    ) {}

    private static final List<SeedProductSpec> DEMO_SPECS = List.of(
            new SeedProductSpec(
                    "Apple iPhone 16 Pro Max", 144900.00, 118500.00, "Apple Authorized Store",
                    "Flagship A18 Pro Bionic chip, 6.9-inch Super Retina XDR ProMotion 120Hz OLED display, 48MP Fusion Camera with 5x tetraprism telephoto zoom, and aerospace-grade Grade 5 Titanium finish.",
                    "Smartphones", 90, 4.9,
                    List.of(
                            "/assets/products/iphone16_pro.jpg",
                            "https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?w=800&auto=format&fit=crop&q=80"
                    )
            ),
            new SeedProductSpec(
                    "Samsung Galaxy S24 Ultra", 129999.00, 104500.00, "Samsung Official Store",
                    "Snapdragon 8 Gen 3 Mobile Platform for Galaxy, Titanium Frame, 200MP Quad Telephoto AI Camera system with embedded S-Pen and Corning Gorilla Armor anti-reflective glass.",
                    "Smartphones", 75, 4.8,
                    List.of(
                            "/assets/products/samsung_s24_ultra.jpg",
                            "https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1580910051074-3eb694886505?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1616348436168-de43ad0db179?w=800&auto=format&fit=crop&q=80"
                    )
            ),
            new SeedProductSpec(
                    "Google Pixel 9 Pro 5G", 109999.00, 88000.00, "Google Authorized Store",
                    "Google Tensor G4 processor, Gemini Nano AI on-device, Super Actua LTPO OLED display, and Super Res Zoom 30x with iconic Pro Camera Visor.",
                    "Smartphones", 50, 4.8,
                    List.of(
                            "/assets/products/pixel_9_pro.jpg",
                            "https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1574944985070-8f3ebc6b79d2?w=800&auto=format&fit=crop&q=80"
                    )
            ),
            new SeedProductSpec(
                    "OnePlus 12 5G (16GB RAM)", 64999.00, 52000.00, "OnePlus Official",
                    "Snapdragon 8 Gen 3, 4th Gen Hasselblad Camera for Mobile with 64MP periscope telephoto, 2K 120Hz ProXDR AMOLED display, and 5400mAh battery with 100W SUPERVOOC charging.",
                    "Smartphones", 60, 4.7,
                    List.of(
                            "/assets/products/oneplus_12.jpg",
                            "https://images.unsplash.com/photo-1565849904461-04a58ad377e0?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1556656793-08538906a9f8?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1546054454-aa26e2b734c7?w=800&auto=format&fit=crop&q=80"
                    )
            ),
            new SeedProductSpec(
                    "Apple MacBook Pro 16\" M3 Max", 349900.00, 294000.00, "Apple Authorized Store",
                    "Apple M3 Max with 16-core CPU, 40-core GPU, 36GB Unified Memory, 1TB NVMe SSD, and 16.2-inch Liquid Retina XDR display delivering up to 22 hours of battery life.",
                    "Laptops", 25, 5.0,
                    List.of(
                            "/assets/products/macbook_pro.jpg",
                            "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1541807084-5c52b6b3adef?w=800&auto=format&fit=crop&q=80"
                    )
            ),
            new SeedProductSpec(
                    "Dell XPS 16 OLED Laptop", 249990.00, 205000.00, "Dell Official Store",
                    "Intel Core Ultra 9 processor, 32GB LPDDR5x RAM, 1TB PCIe Gen 4 NVMe SSD, NVIDIA GeForce RTX 4070 8GB Graphics, and CNC-machined aluminum chassis with InfinityEdge 4K+ OLED touch display.",
                    "Laptops", 30, 4.7,
                    List.of(
                            "https://images.unsplash.com/photo-1593642632823-8f785ba67e45?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1525547719571-a2d4ac8945e2?w=800&auto=format&fit=crop&q=80"
                    )
            ),
            new SeedProductSpec(
                    "Sony WH-1000XM5 Wireless ANC", 29990.00, 23400.00, "Sony Official Store",
                    "Industry-leading Active Noise Cancelling powered by 2 processors and 8 microphones, crystal-clear hands-free calling, LDAC hi-res wireless audio, and 30-hour battery life.",
                    "Audio", 85, 4.8,
                    List.of(
                            "/assets/products/sony_headphones.jpg",
                            "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1484704849700-f032a568e944?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=800&auto=format&fit=crop&q=80"
                    )
            ),
            new SeedProductSpec(
                    "Apple Watch Ultra 2 Titanium", 89900.00, 73500.00, "Apple Authorized Store",
                    "Rugged 49mm aerospace Titanium case, S9 SiP with Double Tap gesture, Precision dual-frequency L1+L5 GPS, 3000-nit Always-On Retina display, and 100m water resistance.",
                    "Wearables", 40, 4.9,
                    List.of(
                            "/assets/products/watch_ultra.jpg",
                            "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1579586337278-3befd40fd17a?w=800&auto=format&fit=crop&q=80"
                    )
            ),
            new SeedProductSpec(
                    "Sony PlayStation 5 Slim 1TB", 54990.00, 45500.00, "Sony Official Store",
                    "Ultra-High Speed 1TB custom SSD, Integrated I/O, Hardware Ray Tracing at up to 4K 120Hz HDR, Tempest 3D AudioTech, and DualSense haptic feedback wireless controller.",
                    "Gaming", 65, 5.0,
                    List.of(
                            "/assets/products/ps5_console.jpg",
                            "https://images.unsplash.com/photo-1606813907291-d86efa9b94db?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1607853202273-797f1c22a38e?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1592840496694-26d035b52b48?w=800&auto=format&fit=crop&q=80"
                    )
            ),
            new SeedProductSpec(
                    "Logitech MX Master 3S Wireless Mouse", 9995.00, 7600.00, "Logitech Store",
                    "8000 DPI Darkfield optical tracking even on glass, Quiet Click tactile switches, MagSpeed electromagnetic scroll wheel, and multi-device Flow connectivity over Logi Bolt and Bluetooth.",
                    "Accessories", 150, 4.8,
                    List.of(
                            "/assets/products/mx_master_mouse.jpg",
                            "https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1586349906319-48d20e9d17e5?w=800&auto=format&fit=crop&q=80"
                    )
            ),
            new SeedProductSpec(
                    "Razer DeathAdder V3 Pro Esports Mouse", 12999.00, 9950.00, "Razer Authorized Store",
                    "Ultra-lightweight 63g ergonomic esports chassis, Focus Pro 30K Optical Sensor, Gen-3 90M-click optical switches, and Razer HyperSpeed low-latency wireless connectivity.",
                    "Accessories", 80, 4.9,
                    List.of(
                            "/assets/products/razer_gaming_mouse.jpg",
                            "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1563297007-0686b7003af7?w=800&auto=format&fit=crop&q=80"
                    )
            ),
            new SeedProductSpec(
                    "Sony Bravia 4K OLED 65\" TV", 189900.00, 152000.00, "Sony Official Store",
                    "Cognitive Processor XR, XR OLED Contrast Pro for pure blacks and peak highlights, Acoustic Surface Audio+ actuator speakers, and HDMI 2.1 4K/120fps VRR support.",
                    "Electronics", 15, 4.8,
                    List.of(
                            "/assets/products/sony_oled_tv.jpg",
                            "https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1593784991095-a205069470b6?w=800&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1461151304267-38535e780c79?w=800&auto=format&fit=crop&q=80"
                    )
            )
    );

    @Override
    @Transactional
    public void run(String... args) {
        ensureMysqlColumnWidths();

        if (productRepository.count() == 0) {
            List<Product> demoProducts = DEMO_SPECS.stream()
                    .map(this::createProductFromSpec)
                    .toList();
            productRepository.saveAll(demoProducts);
            logger.info(">>> Seeded {} products with unit costs and multi-angle images.", demoProducts.size());
            return;
        }

        // Backfill existing DB products with missing unit costs or extra multi-angle images
        Map<String, SeedProductSpec> specsByName = new HashMap<>();
        for (SeedProductSpec spec : DEMO_SPECS) {
            specsByName.put(spec.name(), spec);
        }

        List<Product> existing = productRepository.findAll();
        List<Product> updated = new ArrayList<>();
        for (Product p : existing) {
            boolean dirty = false;
            SeedProductSpec spec = specsByName.get(p.getName());

            if (p.getCostPrice() == null && p.getPrice() != null) {
                double cost = (spec != null && spec.costPrice() != null)
                        ? spec.costPrice()
                        : Math.round(p.getPrice() * 0.80 * 100.0) / 100.0;
                p.setCostPrice(cost);
                dirty = true;
            }

            if (spec != null && p.getImages() != null && p.getImages().size() < 4) {
                Set<String> presentUrls = new HashSet<>();
                for (ProductImage img : p.getImages()) {
                    if (img.getUrl() != null) {
                        presentUrls.add(img.getUrl());
                    }
                }
                for (String candidateUrl : spec.images()) {
                    if (!presentUrls.contains(candidateUrl) && p.getImages().size() < 5) {
                        p.getImages().add(new ProductImage(candidateUrl, p));
                        presentUrls.add(candidateUrl);
                        dirty = true;
                    }
                }
            }

            if (dirty) {
                p.setUpdatedAt(LocalDateTime.now());
                updated.add(p);
            }
        }

        if (!updated.isEmpty()) {
            productRepository.saveAll(updated);
            logger.info(">>> Backfilled unit cost / multi-angle images on {} existing products.", updated.size());
        }
    }

    private void ensureMysqlColumnWidths() {
        if (jdbcTemplate == null || dataSource == null) return;
        try (Connection conn = dataSource.getConnection()) {
            String dbName = conn.getMetaData().getDatabaseProductName();
            if (dbName == null || !dbName.toLowerCase().contains("mysql")) {
                return;
            }
            jdbcTemplate.execute("ALTER TABLE product MODIFY COLUMN description TEXT NOT NULL");
            jdbcTemplate.execute("ALTER TABLE product_image MODIFY COLUMN url VARCHAR(1000) NULL, MODIFY COLUMN public_id VARCHAR(1000) NULL");
            logger.info(">>> Verified MySQL TEXT/VARCHAR(1000) column widths on product & product_image.");
        } catch (Exception ex) {
            logger.warn("Skipping MySQL column width migration check: {}", ex.getMessage());
        }
    }

    private Product createProductFromSpec(SeedProductSpec spec) {
        Product product = new Product(
                null,
                spec.name(),
                spec.price(),
                spec.costPrice(),
                spec.sellerName(),
                spec.description(),
                spec.category(),
                spec.stock(),
                spec.rating(),
                spec.images()
        );
        product.setStatus("ACTIVE");
        product.setCreatedAt(LocalDateTime.now());
        product.setUpdatedAt(LocalDateTime.now());

        Optional<SellerProfile> sellerOpt = sellerProfileRepository.findByBusinessName(spec.sellerName());
        if (sellerOpt.isEmpty()) {
            sellerOpt = sellerProfileRepository.findByBusinessName("EdKart Verified Merchant");
        }
        sellerOpt.ifPresent(product::setSellerProfile);

        return product;
    }
}
