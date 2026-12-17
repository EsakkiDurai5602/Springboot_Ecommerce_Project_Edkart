package com.edcode.edkart.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;

@Entity
public class ProductImage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 1000)
    private String publicId;

    @Column(length = 1000)
    private String url;

    public ProductImage() {
        super();
    }

    public ProductImage(String publicId, String url) {
        this.publicId = publicId;
        this.url = url;
    }

    public Long getId() {
        return id;
    }

    public String getPublicId() {
        return publicId;
    }

    public String getUrl() {
        return url;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public void setPublicId(String publicId) {
        this.publicId = publicId;
    }

    public void setUrl(String url) {
        this.url = url;
    }

    public Product getProduct() {
        return product;
    }

    public void setProduct(Product product) {
        this.product = product;
    }

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id")
    @JsonIgnore
    private Product product;

    public ProductImage(String url, Product product) {
        if (url != null && (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("/") || url.startsWith("data:") || url.startsWith("assets/"))) {
            this.url = url;
            this.publicId = url;
        } else {
            this.url = "/uploads/" + (url != null ? url : "");
            this.publicId = "/" + (url != null ? url : "");
        }
        this.product = product;
    }
}