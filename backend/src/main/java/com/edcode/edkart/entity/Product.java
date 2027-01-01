package com.edcode.edkart.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Entity
@Table(name = "product")
public class Product {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank(message = "Name is required")
    @Column(nullable = false)
    private String name;

    @NotNull(message = "Price is required")
    @PositiveOrZero(message = "Price must be greater than or equal to zero")
    @Column(nullable = false)
    private Double price;

    @PositiveOrZero(message = "Cost price must be greater than or equal to zero")
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    private Double costPrice;

    @NotBlank(message = "Seller is required")
    @Column(nullable = false)
    private String seller;

    @NotBlank(message = "Description is required")
    @Size(max = 5000, message = "Description must be 5000 characters or fewer")
    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @NotBlank(message = "Category is required")
    private String category;

    @Size(max = 120, message = "Brand must be 120 characters or fewer")
    private String brand;

    @Size(max = 120, message = "Subcategory must be 120 characters or fewer")
    private String subcategory;

    @Size(max = 5000, message = "Specifications must be 5000 characters or fewer")
    @Column(columnDefinition = "TEXT")
    private String specifications;

    @NotNull(message = "Stock is required")
    @Column(nullable = false)
    private Integer stock;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "seller_id")
    @JsonIgnore
    private SellerProfile sellerProfile;

    @Column(nullable = false)
    private String status = "ACTIVE"; // ACTIVE, INACTIVE, OUT_OF_STOCK

    @JsonIgnore
    @Column(name = "embedding_v2", columnDefinition = "TEXT")
    private String embeddingV2;

    @JsonIgnore
    @Column(name = "embedding_v2_model", length = 100)
    private String embeddingV2Model;

    @JsonIgnore
    @Column(name = "embedding_v2_dims")
    private Integer embeddingV2Dims;

    @JsonIgnore
    @Column(name = "embedding_v2_updated_at")
    private LocalDateTime embeddingV2UpdatedAt;

    private LocalDateTime createdAt = LocalDateTime.now();
    private LocalDateTime updatedAt = LocalDateTime.now();

    private Double rating = 0.0;

    private Integer numOfReviews = 0;

    @OneToMany(
            cascade = CascadeType.ALL,
            orphanRemoval = true
    )
    @JoinColumn(name = "product_id")
    @OrderBy("id ASC")
    private List<ProductImage> images = new ArrayList<>();

    @OneToMany(
            mappedBy = "product",
            cascade = CascadeType.ALL,
            orphanRemoval = true
    )
    private List<ProductReview> reviews = new ArrayList<>();

    public Product() {
    }

    public Product(Long id, String name, Double price, Double costPrice, String seller,
                   String description, String category,
                   Integer stock, Double rating, List<String> images) {
        this.id = id;
        this.name = name;
        this.price = price;
        this.costPrice = costPrice;
        this.seller = seller;
        this.description = description;
        this.category = category;
        this.stock = stock;
        this.rating = rating;
        if (images != null) {
            this.images = images.stream().map(url -> new ProductImage(url, this)).collect(Collectors.toList());
        } else {
            this.images = new ArrayList<>();
        }
    }

    public Product(Long id, String name, Double price, String seller,
                   String description, String category,
                   Integer stock, Double rating, List<String> images) {
        this(id, name, price, price != null ? Math.round(price * 0.80 * 100.0) / 100.0 : null,
                seller, description, category, stock, rating, images);
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public Double getPrice() {
        return price;
    }

    public Double getCostPrice() {
        return costPrice;
    }

    public String getSeller() {
        return seller;
    }

    public String getDescription() {
        return description;
    }

    public String getCategory() {
        return category;
    }

    public String getBrand() {
        return brand;
    }

    public void setBrand(String brand) {
        this.brand = brand;
    }

    public String getSubcategory() {
        return subcategory;
    }

    public void setSubcategory(String subcategory) {
        this.subcategory = subcategory;
    }

    public String getSpecifications() {
        return specifications;
    }

    public void setSpecifications(String specifications) {
        this.specifications = specifications;
    }

    public Integer getStock() {
        return stock;
    }

    public Double getRating() {
        return rating;
    }

    public Integer getNumOfReviews() {
        return numOfReviews;
    }

    public List<ProductImage> getImages() {
        return images;
    }

    public List<ProductReview> getReviews() {
        return reviews;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public void setName(String name) {
        this.name = name;
    }

    public void setPrice(Double price) {
        this.price = price;
    }

    public void setCostPrice(Double costPrice) {
        this.costPrice = costPrice;
    }

    public void setSeller(String seller) {
        this.seller = seller;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public void setStock(Integer stock) {
        this.stock = stock;
    }

    public void setRating(Double rating) {
        this.rating = rating;
    }

    public void setNumOfReviews(Integer numOfReviews) {
        this.numOfReviews = numOfReviews;
    }
    public void setImages(List<ProductImage> images) {
        if (this.images == null) {
            this.images = new ArrayList<>();
        }
        this.images.clear();
        if (images != null) {
            for (ProductImage img : images) {
                if (img != null && img.getUrl() != null && !img.getUrl().isBlank()) {
                    ProductImage normalized = new ProductImage(img.getUrl().trim(), this);
                    this.images.add(normalized);
                }
            }
        }
    }

    public void setReviews(List<ProductReview> reviews) {
        this.reviews = reviews;
    }

    public SellerProfile getSellerProfile() {
        return sellerProfile;
    }

    public void setSellerProfile(SellerProfile sellerProfile) {
        this.sellerProfile = sellerProfile;
    }

    @JsonProperty("sellerId")
    public Long getSellerId() {
        return sellerProfile != null ? sellerProfile.getId() : null;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    public String getEmbeddingV2() {
        return embeddingV2;
    }

    public void setEmbeddingV2(String embeddingV2) {
        this.embeddingV2 = embeddingV2;
    }

    public String getEmbeddingV2Model() {
        return embeddingV2Model;
    }

    public void setEmbeddingV2Model(String embeddingV2Model) {
        this.embeddingV2Model = embeddingV2Model;
    }

    public Integer getEmbeddingV2Dims() {
        return embeddingV2Dims;
    }

    public void setEmbeddingV2Dims(Integer embeddingV2Dims) {
        this.embeddingV2Dims = embeddingV2Dims;
    }

    public LocalDateTime getEmbeddingV2UpdatedAt() {
        return embeddingV2UpdatedAt;
    }

    public void setEmbeddingV2UpdatedAt(LocalDateTime embeddingV2UpdatedAt) {
        this.embeddingV2UpdatedAt = embeddingV2UpdatedAt;
    }
}