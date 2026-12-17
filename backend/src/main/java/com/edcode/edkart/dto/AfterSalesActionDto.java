package com.edcode.edkart.dto;

public class AfterSalesActionDto {
    private Boolean approved;
    private String note;
    private Boolean restock;
    private String refundReference;

    public Boolean getApproved() { return approved; }
    public void setApproved(Boolean approved) { this.approved = approved; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public Boolean getRestock() { return restock; }
    public void setRestock(Boolean restock) { this.restock = restock; }
    public String getRefundReference() { return refundReference; }
    public void setRefundReference(String refundReference) { this.refundReference = refundReference; }
}
