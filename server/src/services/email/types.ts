export enum EmailTemplate {
  WELCOME = 'WELCOME',
  CAFE_SUBMISSION_APPROVED = 'CAFE_SUBMISSION_APPROVED',
  CAFE_SUBMISSION_REJECTED = 'CAFE_SUBMISSION_REJECTED',
  OWNER_CLAIM_APPROVED = 'OWNER_CLAIM_APPROVED',
  OWNER_CLAIM_REJECTED = 'OWNER_CLAIM_REJECTED',
  REVIEW_APPROVED = 'REVIEW_APPROVED',
  REVIEW_REJECTED = 'REVIEW_REJECTED',
  REVIEW_HIDDEN = 'REVIEW_HIDDEN',
  REVIEW_RESTORED = 'REVIEW_RESTORED',
  CHANGE_REQUEST_APPROVED = 'CHANGE_REQUEST_APPROVED',
  CHANGE_REQUEST_REJECTED = 'CHANGE_REQUEST_REJECTED',
  CAFE_PUBLISHED = 'CAFE_PUBLISHED',
  CAFE_SUSPENDED = 'CAFE_SUSPENDED',
  INQUIRY_RECEIVED = 'INQUIRY_RECEIVED',
  INQUIRY_RESPONDED = 'INQUIRY_RESPONDED',
  LOYALTY_POINTS_AWARDED = 'LOYALTY_POINTS_AWARDED',
  LOYALTY_REDEMPTION_REQUESTED = 'LOYALTY_REDEMPTION_REQUESTED',
  LOYALTY_REDEMPTION_UPDATED = 'LOYALTY_REDEMPTION_UPDATED',
  GIFT_CARD_PURCHASED = 'GIFT_CARD_PURCHASED',
  GIFT_CARD_ISSUED = 'GIFT_CARD_ISSUED',
  GIFT_CARD_RECEIVED = 'GIFT_CARD_RECEIVED',
  GIFT_CARD_REDEEMED = 'GIFT_CARD_REDEEMED',
  GIFT_CARD_REFUNDED = 'GIFT_CARD_REFUNDED',
  ORDER_PLACED = 'ORDER_PLACED',
  ORDER_PICKUP_SCHEDULED = 'ORDER_PICKUP_SCHEDULED',
  ORDER_READY_FOR_PICKUP = 'ORDER_READY_FOR_PICKUP',
  ORDER_PICKED_UP = 'ORDER_PICKED_UP',
  ORDER_DELIVERY_UPDATE = 'ORDER_DELIVERY_UPDATE',
  ORDER_DELIVERED = 'ORDER_DELIVERED',
  RETURN_REQUEST_RECEIVED_OWNER = 'RETURN_REQUEST_RECEIVED_OWNER',
  RETURN_STATUS_UPDATED = 'RETURN_STATUS_UPDATED',
  REFUND_STATUS_UPDATED = 'REFUND_STATUS_UPDATED',
  SUPPORT_CASE_CREATED = 'SUPPORT_CASE_CREATED',
  SUPPORT_CASE_ASSIGNED = 'SUPPORT_CASE_ASSIGNED',
  SUPPORT_CASE_MESSAGE_RECEIVED = 'SUPPORT_CASE_MESSAGE_RECEIVED',
  SUPPORT_CASE_ESCALATED = 'SUPPORT_CASE_ESCALATED',
  SUPPORT_CASE_RESOLVED = 'SUPPORT_CASE_RESOLVED',
  SUPPORT_CASE_REOPENED = 'SUPPORT_CASE_REOPENED',
  SUPPORT_CASE_SLA_BREACH = 'SUPPORT_CASE_SLA_BREACH',
  PROMO_CAMPAIGN_ACTIVATED = 'PROMO_CAMPAIGN_ACTIVATED',
  PROMO_CAMPAIGN_EXPIRED = 'PROMO_CAMPAIGN_EXPIRED',
  PROMO_COUPON_REDEEMED = 'PROMO_COUPON_REDEEMED',
  PROMO_CAMPAIGN_MODERATED = 'PROMO_CAMPAIGN_MODERATED',
  AD_CAMPAIGN_SUBMITTED = 'AD_CAMPAIGN_SUBMITTED',
  AD_CAMPAIGN_MODERATED = 'AD_CAMPAIGN_MODERATED',
  AD_CAMPAIGN_ACTIVATED = 'AD_CAMPAIGN_ACTIVATED',
  AD_CAMPAIGN_BUDGET_ALERT = 'AD_CAMPAIGN_BUDGET_ALERT',
  AD_CAMPAIGN_EXPIRED = 'AD_CAMPAIGN_EXPIRED',
  AD_PAYMENT_UPDATED = 'AD_PAYMENT_UPDATED',
  AD_SUSPICIOUS_ACTIVITY = 'AD_SUSPICIOUS_ACTIVITY',
  ANALYTICS_SCHEDULED_REPORT = 'ANALYTICS_SCHEDULED_REPORT',
  ORG_MEMBER_INVITED = 'ORG_MEMBER_INVITED',
  ORG_STATUS_UPDATED = 'ORG_STATUS_UPDATED',
  ORG_TRANSFER_UPDATED = 'ORG_TRANSFER_UPDATED',
  WORKFORCE_SHIFT_PUBLISHED = 'WORKFORCE_SHIFT_PUBLISHED',
  WORKFORCE_SHIFT_UPDATED = 'WORKFORCE_SHIFT_UPDATED',
  WORKFORCE_LEAVE_UPDATED = 'WORKFORCE_LEAVE_UPDATED',
  WORKFORCE_SWAP_UPDATED = 'WORKFORCE_SWAP_UPDATED',
  WORKFORCE_ATTENDANCE_CORRECTION_UPDATED = 'WORKFORCE_ATTENDANCE_CORRECTION_UPDATED',
  WORKFORCE_ANNOUNCEMENT = 'WORKFORCE_ANNOUNCEMENT',
  PROCUREMENT_PO_APPROVAL_NEEDED = 'PROCUREMENT_PO_APPROVAL_NEEDED',
  PROCUREMENT_PO_APPROVED = 'PROCUREMENT_PO_APPROVED',
  PROCUREMENT_PO_REJECTED = 'PROCUREMENT_PO_REJECTED',
  PROCUREMENT_PO_SENT_TO_SUPPLIER = 'PROCUREMENT_PO_SENT_TO_SUPPLIER',
  PROCUREMENT_GOODS_RECEIVED = 'PROCUREMENT_GOODS_RECEIVED',
}

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  from?: {
    name: string;
    address: string;
  };
}

export interface EmailSendResult {
  success: boolean;
  providerMessageId?: string;
  error?: string;
}

export interface EmailPayloads {
  [EmailTemplate.WELCOME]: {
    name: string;
    exploreUrl: string;
  };
  [EmailTemplate.CAFE_SUBMISSION_APPROVED]: {
    name: string;
    cafeName: string;
    cafeUrl: string;
  };
  [EmailTemplate.CAFE_SUBMISSION_REJECTED]: {
    name: string;
    cafeName: string;
    reason: string;
    submissionUrl?: string;
  };
  [EmailTemplate.OWNER_CLAIM_APPROVED]: {
    name: string;
    cafeName: string;
    dashboardUrl: string;
  };
  [EmailTemplate.OWNER_CLAIM_REJECTED]: {
    name: string;
    cafeName: string;
    reason: string;
    claimUrl?: string;
  };
  [EmailTemplate.REVIEW_APPROVED]: {
    name: string;
    cafeName: string;
    cafeUrl: string;
  };
  [EmailTemplate.REVIEW_REJECTED]: {
    name: string;
    cafeName: string;
    reason?: string;
  };
  [EmailTemplate.REVIEW_HIDDEN]: {
    name: string;
    cafeName: string;
  };
  [EmailTemplate.REVIEW_RESTORED]: {
    name: string;
    cafeName: string;
    cafeUrl: string;
  };
  [EmailTemplate.CHANGE_REQUEST_APPROVED]: {
    name: string;
    cafeName: string;
    changeType: string;
    dashboardUrl: string;
  };
  [EmailTemplate.CHANGE_REQUEST_REJECTED]: {
    name: string;
    cafeName: string;
    changeType: string;
    reason?: string;
    dashboardUrl: string;
  };
  [EmailTemplate.CAFE_PUBLISHED]: {
    name: string;
    cafeName: string;
    cafeUrl: string;
  };
  [EmailTemplate.CAFE_SUSPENDED]: {
    name: string;
    cafeName: string;
    reason?: string;
  };
  [EmailTemplate.INQUIRY_RECEIVED]: {
    ownerName: string;
    cafeName: string;
    subject: string;
    category: string;
    senderName: string;
    messagePreview: string;
    inquiryUrl: string;
  };
  [EmailTemplate.INQUIRY_RESPONDED]: {
    customerName: string;
    cafeName: string;
    subject: string;
    responseMessage: string;
    inquiryUrl?: string;
    cafeUrl: string;
  };
  [EmailTemplate.LOYALTY_POINTS_AWARDED]: {
    customerName: string;
    cafeName: string;
    programName: string;
    pointsAwarded: number;
    newBalance: number;
    description: string;
    dashboardUrl: string;
  };
  [EmailTemplate.LOYALTY_REDEMPTION_REQUESTED]: {
    ownerName: string;
    cafeName: string;
    customerName: string;
    rewardName: string;
    pointsSpent: number;
    redemptionsUrl: string;
  };
  [EmailTemplate.LOYALTY_REDEMPTION_UPDATED]: {
    customerName: string;
    cafeName: string;
    rewardName: string;
    status: string;
    pointsSpent: number;
    reason?: string;
    dashboardUrl: string;
  };
  [EmailTemplate.GIFT_CARD_PURCHASED]: {
    purchaserName: string;
    cafeName: string;
    amount: string;
    recipientName: string;
    status: string;
    paymentInstructions?: string;
    dashboardUrl: string;
  };
  [EmailTemplate.GIFT_CARD_ISSUED]: {
    purchaserName: string;
    cafeName: string;
    amount: string;
    recipientName: string;
    recipientEmail: string;
    dashboardUrl: string;
  };
  [EmailTemplate.GIFT_CARD_RECEIVED]: {
    recipientName: string;
    senderName: string;
    cafeName: string;
    amount: string;
    personalMessage?: string;
    claimUrl: string;
    expiryDate?: string;
  };
  [EmailTemplate.GIFT_CARD_REDEEMED]: {
    recipientName: string;
    cafeName: string;
    redeemedAmount: string;
    remainingBalance: string;
    dashboardUrl: string;
  };
  [EmailTemplate.GIFT_CARD_REFUNDED]: {
    purchaserName: string;
    cafeName: string;
    refundedAmount: string;
    reason: string;
    dashboardUrl: string;
  };
  [EmailTemplate.ORDER_PLACED]: {
    customerName: string;
    cafeName: string;
    orderNumber: string;
    totalAmount: string;
    fulfillmentMethod: string;
    orderUrl: string;
  };
  [EmailTemplate.ORDER_PICKUP_SCHEDULED]: {
    customerName: string;
    cafeName: string;
    orderNumber: string;
    pickupWindowText: string;
    pickupCodeHint?: string;
    orderUrl: string;
  };
  [EmailTemplate.ORDER_READY_FOR_PICKUP]: {
    customerName: string;
    cafeName: string;
    orderNumber: string;
    pickupWindowText?: string;
    pickupCodeHint?: string;
    orderUrl: string;
  };
  [EmailTemplate.ORDER_PICKED_UP]: {
    customerName: string;
    cafeName: string;
    orderNumber: string;
    verifiedAtText: string;
    orderUrl: string;
  };
  [EmailTemplate.ORDER_DELIVERY_UPDATE]: {
    customerName: string;
    cafeName: string;
    orderNumber: string;
    statusLabel: string;
    description: string;
    orderUrl: string;
  };
  [EmailTemplate.ORDER_DELIVERED]: {
    customerName: string;
    cafeName: string;
    orderNumber: string;
    deliveredAtText: string;
    orderUrl: string;
  };
  [EmailTemplate.RETURN_REQUEST_RECEIVED_OWNER]: {
    ownerName: string;
    cafeName: string;
    orderNumber: string;
    returnNumber: string;
    reason: string;
    returnsUrl: string;
  };
  [EmailTemplate.RETURN_STATUS_UPDATED]: {
    customerName: string;
    cafeName: string;
    orderNumber: string;
    returnNumber: string;
    status: string;
    notes?: string;
    orderUrl: string;
  };
  [EmailTemplate.REFUND_STATUS_UPDATED]: {
    customerName: string;
    cafeName: string;
    orderNumber: string;
    refundNumber: string;
    amount: string;
    status: string;
    reason?: string;
    orderUrl: string;
  };
  [EmailTemplate.SUPPORT_CASE_CREATED]: {
    recipientName: string;
    caseNumber: string;
    category: string;
    subject: string;
    priority: string;
    caseUrl: string;
  };
  [EmailTemplate.SUPPORT_CASE_ASSIGNED]: {
    recipientName: string;
    caseNumber: string;
    category: string;
    subject: string;
    priority: string;
    caseUrl: string;
  };
  [EmailTemplate.SUPPORT_CASE_MESSAGE_RECEIVED]: {
    recipientName: string;
    caseNumber: string;
    senderLabel: string;
    subject: string;
    caseUrl: string;
  };
  [EmailTemplate.SUPPORT_CASE_ESCALATED]: {
    recipientName: string;
    caseNumber: string;
    priority: string;
    subject: string;
    caseUrl: string;
  };
  [EmailTemplate.SUPPORT_CASE_RESOLVED]: {
    recipientName: string;
    caseNumber: string;
    outcomeLabel: string;
    subject: string;
    resolutionSummary: string;
    caseUrl: string;
  };
  [EmailTemplate.SUPPORT_CASE_REOPENED]: {
    recipientName: string;
    caseNumber: string;
    subject: string;
    caseUrl: string;
  };
  [EmailTemplate.SUPPORT_CASE_SLA_BREACH]: {
    recipientName: string;
    caseNumber: string;
    priority: string;
    breachType: string;
    caseUrl: string;
  };
  [EmailTemplate.PROMO_CAMPAIGN_ACTIVATED]: {
    ownerName: string;
    cafeName: string;
    campaignName: string;
    startAtText: string;
    endAtText: string;
    manageUrl: string;
  };
  [EmailTemplate.PROMO_CAMPAIGN_EXPIRED]: {
    ownerName: string;
    cafeName: string;
    campaignName: string;
    redeemedCount: number;
    manageUrl: string;
  };
  [EmailTemplate.PROMO_COUPON_REDEEMED]: {
    ownerName: string;
    cafeName: string;
    couponCode: string;
    campaignName: string;
    orderNumber: string;
    discountAmount: string;
    manageUrl: string;
  };
  [EmailTemplate.PROMO_CAMPAIGN_MODERATED]: {
    ownerName: string;
    cafeName: string;
    campaignName: string;
    actionLabel: string;
    reason?: string;
    manageUrl: string;
  };
  [EmailTemplate.AD_CAMPAIGN_SUBMITTED]: {
    recipientName: string;
    cafeName: string;
    campaignName: string;
    placementName: string;
    budgetAmount: string;
    manageUrl: string;
  };
  [EmailTemplate.AD_CAMPAIGN_MODERATED]: {
    ownerName: string;
    cafeName: string;
    campaignName: string;
    statusLabel: string;
    reason?: string;
    manageUrl: string;
  };
  [EmailTemplate.AD_CAMPAIGN_ACTIVATED]: {
    ownerName: string;
    cafeName: string;
    campaignName: string;
    placementName: string;
    startAtText: string;
    endAtText: string;
    manageUrl: string;
  };
  [EmailTemplate.AD_CAMPAIGN_BUDGET_ALERT]: {
    recipientName: string;
    cafeName: string;
    campaignName: string;
    spentAmount: string;
    budgetAmount: string;
    percentUsed: number;
    manageUrl: string;
  };
  [EmailTemplate.AD_CAMPAIGN_EXPIRED]: {
    ownerName: string;
    cafeName: string;
    campaignName: string;
    impressions: number;
    clicks: number;
    spentAmount: string;
    manageUrl: string;
  };
  [EmailTemplate.AD_PAYMENT_UPDATED]: {
    recipientName: string;
    cafeName: string;
    campaignName: string;
    invoiceNumber: string;
    amount: string;
    statusLabel: string;
    reason?: string;
    manageUrl: string;
  };
  [EmailTemplate.AD_SUSPICIOUS_ACTIVITY]: {
    recipientName: string;
    cafeName: string;
    campaignName: string;
    flaggedCount: number;
    summary: string;
    manageUrl: string;
  };
  [EmailTemplate.ANALYTICS_SCHEDULED_REPORT]: {
    recipientName: string;
    scheduleName: string;
    scopeLabel: string;
    periodLabel: string;
    format: string;
    summaryLine: string;
    downloadUrl: string;
  };
  [EmailTemplate.ORG_MEMBER_INVITED]: {
    recipientEmail: string;
    organizationName: string;
    inviterName: string;
    roleLabel: string;
    branchSummary: string;
    expiresAtText: string;
    acceptUrl: string;
  };
  [EmailTemplate.ORG_STATUS_UPDATED]: {
    recipientName: string;
    organizationName: string;
    statusLabel: string;
    reason?: string;
    manageUrl: string;
  };
  [EmailTemplate.ORG_TRANSFER_UPDATED]: {
    recipientName: string;
    organizationName: string;
    transferNumber: string;
    sourceBranchName: string;
    destinationBranchName: string;
    statusLabel: string;
    manageUrl: string;
  };
  [EmailTemplate.WORKFORCE_SHIFT_PUBLISHED]: {
    recipientName: string;
    cafeName: string;
    shiftDateText: string;
    timeWindowText: string;
    jobTitleLabel: string;
    scheduleUrl: string;
  };
  [EmailTemplate.WORKFORCE_SHIFT_UPDATED]: {
    recipientName: string;
    cafeName: string;
    actionLabel: string;
    shiftDateText: string;
    timeWindowText: string;
    reason?: string;
    scheduleUrl: string;
  };
  [EmailTemplate.WORKFORCE_LEAVE_UPDATED]: {
    recipientName: string;
    organizationName: string;
    leaveType: string;
    statusLabel: string;
    periodText: string;
    reviewerNotes?: string;
    leaveUrl: string;
  };
  [EmailTemplate.WORKFORCE_SWAP_UPDATED]: {
    recipientName: string;
    cafeName: string;
    statusLabel: string;
    shiftSummary: string;
    actorName: string;
    note?: string;
    swapsUrl: string;
  };
  [EmailTemplate.WORKFORCE_ATTENDANCE_CORRECTION_UPDATED]: {
    recipientName: string;
    cafeName: string;
    statusLabel: string;
    correctionPeriodText: string;
    reviewerNotes?: string;
    attendanceUrl: string;
  };
  [EmailTemplate.WORKFORCE_ANNOUNCEMENT]: {
    recipientName: string;
    organizationName: string;
    scopeLabel: string;
    title: string;
    requiresAck: boolean;
    announcementsUrl: string;
  };
  [EmailTemplate.PROCUREMENT_PO_APPROVAL_NEEDED]: {
    recipientName: string;
    organizationName: string;
    poNumber: string;
    supplierName: string;
    grandTotalText: string;
    submittedByName: string;
    poUrl: string;
  };
  [EmailTemplate.PROCUREMENT_PO_APPROVED]: {
    recipientName: string;
    organizationName: string;
    poNumber: string;
    supplierName: string;
    grandTotalText: string;
    approverName: string;
    poUrl: string;
  };
  [EmailTemplate.PROCUREMENT_PO_REJECTED]: {
    recipientName: string;
    organizationName: string;
    poNumber: string;
    supplierName: string;
    reason: string;
    reviewerName: string;
    poUrl: string;
  };
  [EmailTemplate.PROCUREMENT_PO_SENT_TO_SUPPLIER]: {
    recipientName: string;
    organizationName: string;
    poNumber: string;
    expectedDeliveryText: string;
    grandTotalText: string;
    destinationSummary: string;
    notes?: string;
  };
  [EmailTemplate.PROCUREMENT_GOODS_RECEIVED]: {
    recipientName: string;
    organizationName: string;
    receiptNumber: string;
    poNumber: string;
    branchName: string;
    receivedUnits: number;
    hasDiscrepancy: boolean;
    receivingUrl: string;
  };
}
