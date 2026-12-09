package com.edcode.edkart.controller;

import com.edcode.edkart.dto.AfterSalesCaseDto;
import com.edcode.edkart.services.AfterSalesService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/admin/after-sales")
@PreAuthorize("hasRole('ADMIN')")
public class AdminAfterSalesController {
    @Autowired
    private AfterSalesService afterSalesService;

    @GetMapping
    public ResponseEntity<List<AfterSalesCaseDto>> getAllCases() {
        return ResponseEntity.ok(afterSalesService.getAllCases());
    }
}
