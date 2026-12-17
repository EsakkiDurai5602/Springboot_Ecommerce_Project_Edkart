package com.edcode.edkart.services;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class ImageStorageService {

    private static final long MAX_IMAGE_BYTES = 5L * 1024 * 1024;
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp", "gif");
    private static final Map<String, String> CONTENT_TYPE_TO_EXT = Map.of(
            "image/jpeg", "jpg",
            "image/jpg", "jpg",
            "image/png", "png",
            "image/webp", "webp",
            "image/gif", "gif"
    );

    @Value("${UPLOADS_DIR:uploads}")
    private String uploadsDir;

    public String storeSellerProductImage(Long sellerId, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Please select an image file to upload.");
        }
        if (file.getSize() > MAX_IMAGE_BYTES) {
            throw new IllegalArgumentException("Image file size must be 5 MB or smaller.");
        }

        String extension = resolveExtension(file);
        if (extension == null) {
            throw new IllegalArgumentException("Only JPG, JPEG, PNG, WEBP, or GIF image files are allowed.");
        }

        try {
            Path directory = Paths.get(uploadsDir).toAbsolutePath().normalize();
            Files.createDirectories(directory);

            String filename = String.format("seller-%d-%s.%s", sellerId, UUID.randomUUID(), extension);
            Path destination = directory.resolve(filename).normalize();
            if (!destination.startsWith(directory)) {
                throw new IllegalArgumentException("Invalid upload path.");
            }

            Files.copy(file.getInputStream(), destination, StandardCopyOption.REPLACE_EXISTING);
            return "/uploads/" + filename;
        } catch (IOException ex) {
            throw new RuntimeException("Failed to save uploaded image: " + ex.getMessage(), ex);
        }
    }

    public boolean deleteSellerProductImage(Long sellerId, String imageUrl) {
        if (sellerId == null || imageUrl == null || !imageUrl.startsWith("/uploads/")) {
            return false;
        }
        String filename = imageUrl.substring("/uploads/".length()).trim();
        String expectedPrefix = "seller-" + sellerId + "-";
        if (!filename.startsWith(expectedPrefix) || filename.contains("/") || filename.contains("\\") || filename.contains("..")) {
            return false;
        }
        try {
            Path directory = Paths.get(uploadsDir).toAbsolutePath().normalize();
            Path target = directory.resolve(filename).normalize();
            if (!target.startsWith(directory)) {
                return false;
            }
            return Files.deleteIfExists(target);
        } catch (IOException ex) {
            return false;
        }
    }

    private String resolveExtension(MultipartFile file) {
        String contentType = file.getContentType();
        if (contentType != null) {
            String normalizedType = contentType.toLowerCase(Locale.ROOT).split(";")[0].trim();
            if (CONTENT_TYPE_TO_EXT.containsKey(normalizedType)) {
                return CONTENT_TYPE_TO_EXT.get(normalizedType);
            }
        }
        String original = file.getOriginalFilename();
        if (original != null) {
            int dot = original.lastIndexOf('.');
            if (dot >= 0 && dot < original.length() - 1) {
                String ext = original.substring(dot + 1).toLowerCase(Locale.ROOT);
                if (ALLOWED_EXTENSIONS.contains(ext)) {
                    return "jpeg".equals(ext) ? "jpg" : ext;
                }
            }
        }
        return null;
    }
}
