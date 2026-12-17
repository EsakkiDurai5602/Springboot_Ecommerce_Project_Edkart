package com.edcode.edkart.dto;


import java.util.ArrayList;
import java.util.List;

public class ProductDto {
    private Long id;

    private String name;

    private Double price;
    private Double originalPrice;
    private Double discountAmount = 0.0;
    private Double discountPercent = 0.0;
    private Long activeDiscountId;
    private String activeDiscountName;
    private String activeDiscountType;
    private Double costPrice;

    private String seller;
    private Long sellerId;
    private String status = "ACTIVE";

    private String description;
    private String specifications;

    private String category;
    private String brand;
    private String subcategory;

    private Integer stock;

    private Double rating = 0.0;

    private Integer numOfReviews = 0;

    private List<ProductImageDto> images = new ArrayList<>();


    private List<ProductReviewDto> reviews = new ArrayList<>();
//
//    public ProductDto(Product product) {
//        this.id = product.getId();
//        this.name = product.getName();
//        this.price = product.getPrice();
//        this.seller = product.getSeller();
//        this.description = product.getDescription();
//        this.category = product.getCategory();
//        this.stock = product.getStock();
//        this.rating = product.getRating();
//        this.numOfReviews = product.getNumOfReviews();
//        this.images = product.getImages();
//        this.reviews = product.getReviews();
//    }

    public ProductDto(){

    }

    public ProductDto(Long id, String name, Double price, String seller,
                   String description, String category,
                   Integer stock, Double rating) {
        this.id = id;
        this.name = name;
        this.price = price;
        this.seller = seller;
        this.description = description;
        this.category = category;
        this.stock = stock;
        this.rating = rating;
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

    public Integer getStock() {
        return stock;
    }

    public Double getRating() {
        return rating;
    }

    public Integer getNumOfReviews() {
        return numOfReviews;
    }

    public List<ProductImageDto> getImages() {
        return images;
    }

    public List<ProductReviewDto> getReviews() {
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

    public void setImages(List<ProductImageDto> images) {
        this.images = images;
    }

    public void setReviews(List<ProductReviewDto> reviews) {
        this.reviews = reviews;
    }

    public Long getSellerId() {
        return sellerId;
    }

    public void setSellerId(Long sellerId) {
        this.sellerId = sellerId;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public Double getOriginalPrice() {
        return originalPrice;
    }

    public void setOriginalPrice(Double originalPrice) {
        this.originalPrice = originalPrice;
    }

    public Double getDiscountAmount() {
        return discountAmount;
    }

    public void setDiscountAmount(Double discountAmount) {
        this.discountAmount = discountAmount;
    }

    public Double getDiscountPercent() {
        return discountPercent;
    }

    public void setDiscountPercent(Double discountPercent) {
        this.discountPercent = discountPercent;
    }

    public Long getActiveDiscountId() {
        return activeDiscountId;
    }

    public void setActiveDiscountId(Long activeDiscountId) {
        this.activeDiscountId = activeDiscountId;
    }

    public String getActiveDiscountName() {
        return activeDiscountName;
    }

    public void setActiveDiscountName(String activeDiscountName) {
        this.activeDiscountName = activeDiscountName;
    }

    public String getActiveDiscountType() {
        return activeDiscountType;
    }

    public void setActiveDiscountType(String activeDiscountType) {
        this.activeDiscountType = activeDiscountType;
    }

    public String getSpecifications() {
        return specifications;
    }

    public void setSpecifications(String specifications) {
        this.specifications = specifications;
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
}
