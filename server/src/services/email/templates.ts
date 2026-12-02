import { EmailTemplate, EmailPayloads } from './types.js';

interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function renderTemplate<T extends EmailTemplate>(
  template: T,
  payload: EmailPayloads[T]
): RenderedEmail {
  const p = (payload || {}) as any;

  switch (template) {
    case EmailTemplate.WELCOME:
      return {
        subject: `Welcome to CafeFinder, ${p.name || 'Friend'}!`,
        html: `<h2>Welcome to CafeFinder!</h2><p>Hi ${p.name || 'there'},</p><p>We are thrilled to have you join our community of coffee lovers. Start discovering amazing local cafes now.</p><p><a href="${p.exploreUrl || '#'}">Explore Cafes</a></p>`,
        text: `Welcome to CafeFinder, ${p.name || 'there'}! Explore cafes: ${p.exploreUrl || ''}`,
      };

    case EmailTemplate.CAFE_SUBMISSION_APPROVED:
      return {
        subject: `Your cafe submission for "${p.cafeName}" has been approved!`,
        html: `<h2>Good news!</h2><p>Hi ${p.name || 'there'},</p><p>Your cafe submission for <strong>${p.cafeName}</strong> has been approved and published to CafeFinder!</p><p><a href="${p.cafeUrl || '#'}">View Cafe Profile</a></p>`,
        text: `Your cafe submission for "${p.cafeName}" has been approved! View it here: ${p.cafeUrl || ''}`,
      };

    case EmailTemplate.CAFE_SUBMISSION_REJECTED:
      return {
        subject: `Update on your cafe submission for "${p.cafeName}"`,
        html: `<h2>Submission Update</h2><p>Hi ${p.name || 'there'},</p><p>Unfortunately, your submission for <strong>${p.cafeName}</strong> could not be approved at this time.</p><p><strong>Reason:</strong> ${p.reason || 'Did not meet listing criteria.'}</p>`,
        text: `Update on your submission for "${p.cafeName}": Unfortunately it was not approved. Reason: ${p.reason || 'Did not meet listing criteria.'}`,
      };

    case EmailTemplate.OWNER_CLAIM_APPROVED:
      return {
        subject: `Your ownership claim for "${p.cafeName}" has been approved!`,
        html: `<h2>Congratulations!</h2><p>Hi ${p.name || 'there'},</p><p>Your claim for <strong>${p.cafeName}</strong> has been verified and approved.</p><p><a href="${p.dashboardUrl || '#'}">Access Owner Dashboard</a></p>`,
        text: `Your ownership claim for "${p.cafeName}" has been approved! Dashboard: ${p.dashboardUrl || ''}`,
      };

    case EmailTemplate.OWNER_CLAIM_REJECTED:
      return {
        subject: `Ownership claim update for "${p.cafeName}"`,
        html: `<h2>Claim Update</h2><p>Hi ${p.name || 'there'},</p><p>We could not verify your ownership claim for <strong>${p.cafeName}</strong>.</p><p><strong>Reason:</strong> ${p.reason || 'Verification requirements not met.'}</p>`,
        text: `Claim update for "${p.cafeName}": Verification not met. Reason: ${p.reason || ''}`,
      };

    case EmailTemplate.REVIEW_APPROVED:
      return {
        subject: `Your review for "${p.cafeName}" is now live!`,
        html: `<h2>Review Published</h2><p>Hi ${p.name || 'there'},</p><p>Your review for <strong>${p.cafeName}</strong> has been published.</p><p><a href="${p.cafeUrl || '#'}">View Review</a></p>`,
        text: `Your review for "${p.cafeName}" has been published: ${p.cafeUrl || ''}`,
      };

    case EmailTemplate.REVIEW_REJECTED:
      return {
        subject: `Update on your review for "${p.cafeName}"`,
        html: `<h2>Review Notice</h2><p>Hi ${p.name || 'there'},</p><p>Your review for <strong>${p.cafeName}</strong> could not be published because it violated community guidelines.</p><p>${p.reason ? `Reason: ${p.reason}` : ''}</p>`,
        text: `Your review for "${p.cafeName}" could not be published. ${p.reason ? `Reason: ${p.reason}` : ''}`,
      };

    case EmailTemplate.REVIEW_HIDDEN:
      return {
        subject: `Your review for "${p.cafeName}" has been hidden`,
        html: `<h2>Review Hidden</h2><p>Hi ${p.name || 'there'},</p><p>Your review for <strong>${p.cafeName}</strong> has been hidden pending moderation.</p>`,
        text: `Your review for "${p.cafeName}" has been hidden pending moderation.`,
      };

    case EmailTemplate.REVIEW_RESTORED:
      return {
        subject: `Your review for "${p.cafeName}" has been restored`,
        html: `<h2>Review Restored</h2><p>Hi ${p.name || 'there'},</p><p>Following review, your post for <strong>${p.cafeName}</strong> has been restored.</p><p><a href="${p.cafeUrl || '#'}">View Review</a></p>`,
        text: `Your review for "${p.cafeName}" has been restored: ${p.cafeUrl || ''}`,
      };

    case EmailTemplate.CHANGE_REQUEST_APPROVED:
      return {
        subject: `Change request for "${p.cafeName}" has been approved`,
        html: `<h2>Changes Approved</h2><p>Hi ${p.name || 'there'},</p><p>Your proposed update (${p.changeType}) for <strong>${p.cafeName}</strong> has been applied.</p>`,
        text: `Your change request for "${p.cafeName}" (${p.changeType}) has been approved.`,
      };

    case EmailTemplate.CHANGE_REQUEST_REJECTED:
      return {
        subject: `Change request for "${p.cafeName}" was not approved`,
        html: `<h2>Changes Not Approved</h2><p>Hi ${p.name || 'there'},</p><p>Your proposed change (${p.changeType}) for <strong>${p.cafeName}</strong> was rejected.</p><p>${p.reason ? `Reason: ${p.reason}` : ''}</p>`,
        text: `Your change request for "${p.cafeName}" was rejected. ${p.reason || ''}`,
      };

    case EmailTemplate.CAFE_PUBLISHED:
      return {
        subject: `"${p.cafeName}" is now published on CafeFinder`,
        html: `<h2>Cafe Published!</h2><p>Hi ${p.name || 'there'},</p><p><strong>${p.cafeName}</strong> is now live on CafeFinder.</p><p><a href="${p.cafeUrl || '#'}">View Cafe</a></p>`,
        text: `"${p.cafeName}" is now published on CafeFinder: ${p.cafeUrl || ''}`,
      };

    case EmailTemplate.CAFE_SUSPENDED:
      return {
        subject: `Important notice regarding "${p.cafeName}" listing`,
        html: `<h2>Listing Notice</h2><p>Hi ${p.name || 'there'},</p><p>Your listing for <strong>${p.cafeName}</strong> has been temporarily suspended.</p><p>${p.reason ? `Reason: ${p.reason}` : ''}</p>`,
        text: `Your listing for "${p.cafeName}" has been suspended. ${p.reason || ''}`,
      };

    case EmailTemplate.INQUIRY_RECEIVED:
      return {
        subject: `New customer inquiry for ${p.cafeName}: ${p.subject}`,
        html: `<h2>New Inquiry Received</h2><p>Hi ${p.ownerName || 'there'},</p><p>You have a new inquiry from <strong>${p.senderName}</strong> regarding <strong>${p.cafeName}</strong>.</p><p><strong>Topic:</strong> ${p.category}</p><p><em>"${p.messagePreview}"</em></p><p><a href="${p.inquiryUrl || '#'}">Respond in Dashboard</a></p>`,
        text: `New customer inquiry for ${p.cafeName} from ${p.senderName}: "${p.subject}". View: ${p.inquiryUrl || ''}`,
      };

    case EmailTemplate.INQUIRY_RESPONDED:
      return {
        subject: `Response from ${p.cafeName}: ${p.subject}`,
        html: `<h2>Response Received</h2><p>Hi ${p.customerName || 'there'},</p><p><strong>${p.cafeName}</strong> has responded to your inquiry:</p><blockquote style="border-left: 3px solid #78350f; padding-left: 10px; margin: 10px 0;">${p.responseMessage}</blockquote><p><a href="${p.cafeUrl || '#'}">Visit Cafe Page</a></p>`,
        text: `Response from ${p.cafeName} regarding "${p.subject}":\n\n${p.responseMessage}`,
      };

    case EmailTemplate.LOYALTY_POINTS_AWARDED:
      return {
        subject: `You earned ${p.pointsAwarded} points at ${p.cafeName}!`,
        html: `<h2>Points Earned!</h2><p>Hi ${p.customerName || 'there'},</p><p>You've earned <strong>${p.pointsAwarded} points</strong> with the <strong>${p.programName}</strong> at <strong>${p.cafeName}</strong>!</p><p>Your current balance is: <strong>${p.newBalance} points</strong>.</p><p><a href="${p.dashboardUrl || '#'}">View Your Rewards</a></p>`,
        text: `You earned ${p.pointsAwarded} points at ${p.cafeName}! New balance: ${p.newBalance} points.`,
      };

    case EmailTemplate.LOYALTY_REDEMPTION_REQUESTED:
      return {
        subject: `New reward redemption request: ${p.rewardName}`,
        html: `<h2>Redemption Requested</h2><p>Hi ${p.ownerName || 'there'},</p><p>Customer <strong>${p.customerName}</strong> has requested to redeem <strong>${p.rewardName}</strong> (${p.pointsSpent} points) at <strong>${p.cafeName}</strong>.</p><p><a href="${p.redemptionsUrl || '#'}">Process in Dashboard</a></p>`,
        text: `New redemption request at ${p.cafeName}: ${p.customerName} requested ${p.rewardName}.`,
      };

    case EmailTemplate.LOYALTY_REDEMPTION_UPDATED:
      return {
        subject: `Your reward redemption for "${p.rewardName}" is ${p.status}`,
        html: `<h2>Redemption Status Update</h2><p>Hi ${p.customerName || 'there'},</p><p>Your redemption for <strong>${p.rewardName}</strong> at <strong>${p.cafeName}</strong> is now: <strong>${p.status}</strong>.</p>${p.reason ? `<p>Note: ${p.reason}</p>` : ''}<p><a href="${p.dashboardUrl || '#'}">View Loyalty Dashboard</a></p>`,
        text: `Your redemption for "${p.rewardName}" at ${p.cafeName} is ${p.status}.`,
      };

    case EmailTemplate.GIFT_CARD_PURCHASED:
      return {
        subject: `Gift card order received for ${p.cafeName} (${p.amount})`,
        html: `<h2>Gift Card Order Received</h2><p>Hi ${p.purchaserName || 'there'},</p><p>Thank you for purchasing a digital gift card for <strong>${p.cafeName}</strong> in the amount of <strong>${p.amount}</strong> for <strong>${p.recipientName}</strong>.</p><p>Order Status: <strong>${p.status}</strong></p>${p.paymentInstructions ? `<div style="background:#fffbeb;padding:12px;border:1px solid #fde68a;border-radius:8px;margin:12px 0;"><strong>Payment Instructions:</strong><p>${p.paymentInstructions}</p></div>` : ''}<p><a href="${p.dashboardUrl || '#'}">View Gift Card Purchases</a></p>`,
        text: `Gift card order received for ${p.cafeName} (${p.amount}) for ${p.recipientName}. Status: ${p.status}`,
      };

    case EmailTemplate.GIFT_CARD_ISSUED:
      return {
        subject: `Your gift card for ${p.cafeName} is active! (${p.amount})`,
        html: `<h2>Gift Card Activated!</h2><p>Hi ${p.purchaserName || 'there'},</p><p>Payment for your <strong>${p.amount}</strong> digital gift card for <strong>${p.cafeName}</strong> has been verified. The voucher has been issued and sent to <strong>${p.recipientName}</strong> (${p.recipientEmail}).</p><p><a href="${p.dashboardUrl || '#'}">View Your Gift Cards</a></p>`,
        text: `Your ${p.amount} gift card for ${p.cafeName} has been activated and sent to ${p.recipientName}.`,
      };

    case EmailTemplate.GIFT_CARD_RECEIVED:
      return {
        subject: `🎁 You received a ${p.amount} gift card for ${p.cafeName}!`,
        html: `<h2>You've Received a Coffee Gift Card!</h2><p>Hi ${p.recipientName || 'there'},</p><p><strong>${p.senderName}</strong> has sent you a <strong>${p.amount}</strong> digital gift card for <strong>${p.cafeName}</strong>!</p>${p.personalMessage ? `<blockquote style="border-left: 3px solid #b45309; padding-left: 12px; margin: 16px 0; color: #451a03; font-style: italic;">"${p.personalMessage}"</blockquote>` : ''}<p><a href="${p.claimUrl}" style="display:inline-block;background:#b45309;color:#ffffff;padding:10px 20px;text-decoration:none;border-radius:6px;font-weight:bold;">Claim & View Your Gift Card</a></p>${p.expiryDate ? `<p style="font-size:12px;color:#6b7280;">Valid until: ${p.expiryDate}</p>` : ''}`,
        text: `You received a ${p.amount} gift card for ${p.cafeName} from ${p.senderName}! Claim it here: ${p.claimUrl}`,
      };

    case EmailTemplate.GIFT_CARD_REDEEMED:
      return {
        subject: `Gift card redemption confirmed: ${p.redeemedAmount} at ${p.cafeName}`,
        html: `<h2>Redemption Confirmed</h2><p>Hi ${p.recipientName || 'there'},</p><p>You successfully redeemed <strong>${p.redeemedAmount}</strong> of your gift card at <strong>${p.cafeName}</strong>.</p><p>Remaining Balance: <strong>${p.remainingBalance}</strong></p><p><a href="${p.dashboardUrl || '#'}">View Gift Card Wallet</a></p>`,
        text: `Redeemed ${p.redeemedAmount} at ${p.cafeName}. Remaining balance: ${p.remainingBalance}.`,
      };

    case EmailTemplate.GIFT_CARD_REFUNDED:
      return {
        subject: `Gift card refund processed: ${p.refundedAmount} (${p.cafeName})`,
        html: `<h2>Gift Card Refund Processed</h2><p>Hi ${p.purchaserName || 'there'},</p><p>A refund of <strong>${p.refundedAmount}</strong> has been processed for your gift card for <strong>${p.cafeName}</strong>.</p><p>Reason: ${p.reason}</p><p><a href="${p.dashboardUrl || '#'}">View Account Details</a></p>`,
        text: `Gift card refund of ${p.refundedAmount} processed for ${p.cafeName}. Reason: ${p.reason}`,
      };

    case EmailTemplate.ORDER_PLACED:
      return {
        subject: `Order ${p.orderNumber} placed at ${p.cafeName}`,
        html: `<h2>Order Received</h2><p>Hi ${p.customerName || 'there'},</p><p>Thank you for ordering from <strong>${p.cafeName}</strong>. Order <strong>${p.orderNumber}</strong> (${p.fulfillmentMethod}) totaling <strong>${p.totalAmount}</strong> has been received.</p><p><a href="${p.orderUrl || '#'}">Track Your Order</a></p>`,
        text: `Order ${p.orderNumber} placed at ${p.cafeName} (${p.totalAmount}). Track: ${p.orderUrl || ''}`,
      };

    case EmailTemplate.ORDER_PICKUP_SCHEDULED:
      return {
        subject: `Pickup scheduled for Order ${p.orderNumber} at ${p.cafeName}`,
        html: `<h2>Pickup Window Confirmed</h2><p>Hi ${p.customerName || 'there'},</p><p>Your pickup for order <strong>${p.orderNumber}</strong> at <strong>${p.cafeName}</strong> is scheduled for <strong>${p.pickupWindowText}</strong>.</p>${p.pickupCodeHint ? `<p>Pickup verification code hint: <code>${p.pickupCodeHint}</code>. View your full verification code inside your order dashboard.</p>` : ''}<p><a href="${p.orderUrl || '#'}">View Order &amp; Pickup Code</a></p>`,
        text: `Pickup scheduled for Order ${p.orderNumber} at ${p.cafeName}: ${p.pickupWindowText}. View your pickup code at ${p.orderUrl || ''}`,
      };

    case EmailTemplate.ORDER_READY_FOR_PICKUP:
      return {
        subject: `Order ${p.orderNumber} is ready for pickup at ${p.cafeName}!`,
        html: `<h2>Ready for Pickup</h2><p>Hi ${p.customerName || 'there'},</p><p>Your order <strong>${p.orderNumber}</strong> from <strong>${p.cafeName}</strong> is ready for collection!</p>${p.pickupWindowText ? `<p>Scheduled window: <strong>${p.pickupWindowText}</strong></p>` : ''}<p>Please present your secure pickup verification code${p.pickupCodeHint ? ` (${p.pickupCodeHint})` : ''} at the counter. You can view your full code on your order detail page.</p><p><a href="${p.orderUrl || '#'}">Open Order &amp; Verification Code</a></p>`,
        text: `Your order ${p.orderNumber} is ready for pickup at ${p.cafeName}. Open ${p.orderUrl || ''} for your verification code.`,
      };

    case EmailTemplate.ORDER_PICKED_UP:
      return {
        subject: `Pickup verified for Order ${p.orderNumber} (${p.cafeName})`,
        html: `<h2>Order Picked Up</h2><p>Hi ${p.customerName || 'there'},</p><p>Your pickup for order <strong>${p.orderNumber}</strong> at <strong>${p.cafeName}</strong> was verified at ${p.verifiedAtText}.</p><p><a href="${p.orderUrl || '#'}">View Order Receipt</a></p>`,
        text: `Pickup verified for Order ${p.orderNumber} at ${p.cafeName} (${p.verifiedAtText}).`,
      };

    case EmailTemplate.ORDER_DELIVERY_UPDATE:
      return {
        subject: `Delivery update for Order ${p.orderNumber}: ${p.statusLabel}`,
        html: `<h2>Order Delivery Update</h2><p>Hi ${p.customerName || 'there'},</p><p>Status for your order <strong>${p.orderNumber}</strong> from <strong>${p.cafeName}</strong>: <strong>${p.statusLabel}</strong>.</p><p>${p.description || ''}</p><p><a href="${p.orderUrl || '#'}">Track Order</a></p>`,
        text: `Order ${p.orderNumber} (${p.cafeName}): ${p.statusLabel}. ${p.description || ''}`,
      };

    case EmailTemplate.ORDER_DELIVERED:
      return {
        subject: `Order ${p.orderNumber} delivered (${p.cafeName})`,
        html: `<h2>Order Delivered</h2><p>Hi ${p.customerName || 'there'},</p><p>Your order <strong>${p.orderNumber}</strong> from <strong>${p.cafeName}</strong> has been marked delivered (${p.deliveredAtText}).</p><p><a href="${p.orderUrl || '#'}">View Order Details</a></p>`,
        text: `Order ${p.orderNumber} from ${p.cafeName} was delivered on ${p.deliveredAtText}.`,
      };

    case EmailTemplate.RETURN_REQUEST_RECEIVED_OWNER:
      return {
        subject: `New return request ${p.returnNumber} for Order ${p.orderNumber}`,
        html: `<h2>New Customer Return Request</h2><p>Hi ${p.ownerName || 'there'},</p><p>A customer submitted return request <strong>${p.returnNumber}</strong> for order <strong>${p.orderNumber}</strong> at <strong>${p.cafeName}</strong>.</p><p><strong>Reason:</strong> ${p.reason}</p><p><a href="${p.returnsUrl || '#'}">Review Return Request</a></p>`,
        text: `New return request ${p.returnNumber} for Order ${p.orderNumber} (${p.reason}). Review: ${p.returnsUrl || ''}`,
      };

    case EmailTemplate.RETURN_STATUS_UPDATED:
      return {
        subject: `Return ${p.returnNumber} status: ${p.status}`,
        html: `<h2>Return Request Update</h2><p>Hi ${p.customerName || 'there'},</p><p>Your return request <strong>${p.returnNumber}</strong> (Order ${p.orderNumber} at <strong>${p.cafeName}</strong>) is now: <strong>${p.status}</strong>.</p>${p.notes ? `<p><strong>Details:</strong> ${p.notes}</p>` : ''}<p><a href="${p.orderUrl || '#'}">View Order &amp; Return Status</a></p>`,
        text: `Return ${p.returnNumber} for Order ${p.orderNumber} is now ${p.status}. ${p.notes || ''}`,
      };

    case EmailTemplate.REFUND_STATUS_UPDATED:
      return {
        subject: `Refund ${p.refundNumber} (${p.amount}) status: ${p.status}`,
        html: `<h2>Refund Update</h2><p>Hi ${p.customerName || 'there'},</p><p>Refund <strong>${p.refundNumber}</strong> of <strong>${p.amount}</strong> for Order <strong>${p.orderNumber}</strong> at <strong>${p.cafeName}</strong> is now: <strong>${p.status}</strong>.</p>${p.reason ? `<p><strong>Note:</strong> ${p.reason}</p>` : ''}<p><a href="${p.orderUrl || '#'}">View Order Details</a></p>`,
        text: `Refund ${p.refundNumber} (${p.amount}) for Order ${p.orderNumber} is now ${p.status}. ${p.reason || ''}`,
      };

    case EmailTemplate.SUPPORT_CASE_CREATED:
      return {
        subject: `[${p.caseNumber}] Support Case Received: ${p.subject}`,
        html: `<h2>Support Case Created</h2><p>Hi ${p.recipientName || 'there'},</p><p>Your support request <strong>${p.caseNumber}</strong> (${p.category}, Priority: <strong>${p.priority}</strong>) has been logged.</p><p><strong>Subject:</strong> ${p.subject}</p><p><a href="${p.caseUrl || '#'}">View Support Case</a></p>`,
        text: `Support Case ${p.caseNumber} (${p.category}, ${p.priority}) received: ${p.subject}. View: ${p.caseUrl || ''}`,
      };

    case EmailTemplate.SUPPORT_CASE_ASSIGNED:
      return {
        subject: `[${p.caseNumber}] Support Case Assigned (${p.priority})`,
        html: `<h2>Support Case Assigned</h2><p>Hi ${p.recipientName || 'there'},</p><p>Support case <strong>${p.caseNumber}</strong> (${p.category}, Priority: <strong>${p.priority}</strong>) has been assigned for review.</p><p><strong>Subject:</strong> ${p.subject}</p><p><a href="${p.caseUrl || '#'}">Open Case Portal</a></p>`,
        text: `Support case ${p.caseNumber} (${p.priority}) assigned: ${p.subject}. Open: ${p.caseUrl || ''}`,
      };

    case EmailTemplate.SUPPORT_CASE_MESSAGE_RECEIVED:
      return {
        subject: `[${p.caseNumber}] New Update on Your Support Case`,
        html: `<h2>New Support Case Message</h2><p>Hi ${p.recipientName || 'there'},</p><p><strong>${p.senderLabel || 'Support Team'}</strong> posted a new reply on case <strong>${p.caseNumber}</strong> (${p.subject}).</p><p>Sign in to view the full conversation securely.</p><p><a href="${p.caseUrl || '#'}">View Conversation</a></p>`,
        text: `${p.senderLabel || 'Support Team'} posted a reply on support case ${p.caseNumber}. View securely at ${p.caseUrl || ''}`,
      };

    case EmailTemplate.SUPPORT_CASE_ESCALATED:
      return {
        subject: `[${p.caseNumber}] Case Escalated (${p.priority})`,
        html: `<h2>Support Case Escalated</h2><p>Hi ${p.recipientName || 'there'},</p><p>Support case <strong>${p.caseNumber}</strong> (${p.subject}) has been escalated for specialist review.</p><p><a href="${p.caseUrl || '#'}">Inspect Support Case</a></p>`,
        text: `Support case ${p.caseNumber} escalated (${p.priority}). Inspect: ${p.caseUrl || ''}`,
      };

    case EmailTemplate.SUPPORT_CASE_RESOLVED:
      return {
        subject: `[${p.caseNumber}] Support Case Resolved: ${p.outcomeLabel}`,
        html: `<h2>Support Case Resolved</h2><p>Hi ${p.recipientName || 'there'},</p><p>Support case <strong>${p.caseNumber}</strong> (${p.subject}) has been marked <strong>Resolved</strong>.</p><p><strong>Outcome:</strong> ${p.outcomeLabel}</p>${p.resolutionSummary ? `<p><strong>Summary:</strong> ${p.resolutionSummary}</p>` : ''}<p><a href="${p.caseUrl || '#'}">Review Resolution</a></p>`,
        text: `Support case ${p.caseNumber} resolved (${p.outcomeLabel}). ${p.resolutionSummary || ''} Review: ${p.caseUrl || ''}`,
      };

    case EmailTemplate.SUPPORT_CASE_REOPENED:
      return {
        subject: `[${p.caseNumber}] Support Case Reopened`,
        html: `<h2>Support Case Reopened</h2><p>Hi ${p.recipientName || 'there'},</p><p>Support case <strong>${p.caseNumber}</strong> (${p.subject}) has been reopened for further review.</p><p><a href="${p.caseUrl || '#'}">Open Case</a></p>`,
        text: `Support case ${p.caseNumber} reopened: ${p.caseUrl || ''}`,
      };

    case EmailTemplate.SUPPORT_CASE_SLA_BREACH:
      return {
        subject: `[SLA Alert] ${p.caseNumber} (${p.priority}) ${p.breachType}`,
        html: `<h2>Support SLA Alert</h2><p>Hi ${p.recipientName || 'there'},</p><p>Case <strong>${p.caseNumber}</strong> (${p.priority}) requires immediate attention: <strong>${p.breachType}</strong>.</p><p><a href="${p.caseUrl || '#'}">Open Case Queue</a></p>`,
        text: `SLA Alert for ${p.caseNumber} (${p.priority}): ${p.breachType}. Open: ${p.caseUrl || ''}`,
      };

    case EmailTemplate.PROMO_CAMPAIGN_ACTIVATED:
      return {
        subject: `Promotional Campaign Active: ${p.campaignName} (${p.cafeName})`,
        html: `<h2>Campaign Is Now Live</h2><p>Hi ${p.ownerName || 'there'},</p><p>Your promotional campaign <strong>${p.campaignName}</strong> for <strong>${p.cafeName}</strong> is now <strong>ACTIVE</strong> (${p.startAtText} – ${p.endAtText}).</p><p><a href="${p.manageUrl || '#'}">View Campaign Performance</a></p>`,
        text: `Campaign "${p.campaignName}" for ${p.cafeName} is now ACTIVE (${p.startAtText} – ${p.endAtText}). Manage: ${p.manageUrl || ''}`,
      };

    case EmailTemplate.PROMO_CAMPAIGN_EXPIRED:
      return {
        subject: `Campaign Ended: ${p.campaignName} (${p.cafeName})`,
        html: `<h2>Promotional Campaign Completed</h2><p>Hi ${p.ownerName || 'there'},</p><p>Your promotional campaign <strong>${p.campaignName}</strong> for <strong>${p.cafeName}</strong> has ended according to schedule with <strong>${p.redeemedCount ?? 0}</strong> verified redemptions.</p><p><a href="${p.manageUrl || '#'}">Review Campaign Analytics</a></p>`,
        text: `Campaign "${p.campaignName}" for ${p.cafeName} has ended with ${p.redeemedCount ?? 0} redemptions. Analytics: ${p.manageUrl || ''}`,
      };

    case EmailTemplate.PROMO_COUPON_REDEEMED:
      return {
        subject: `Coupon ${p.couponCode} Redeemed on Order ${p.orderNumber}`,
        html: `<h2>Coupon Redemption Confirmed</h2><p>Hi ${p.ownerName || 'there'},</p><p>Coupon <strong>${p.couponCode}</strong> from campaign <strong>${p.campaignName}</strong> was redeemed on verified order <strong>${p.orderNumber}</strong> (${p.cafeName}) with a discount of <strong>${p.discountAmount}</strong>.</p><p><a href="${p.manageUrl || '#'}">View Promotion Analytics</a></p>`,
        text: `Coupon ${p.couponCode} (${p.campaignName}) was redeemed on Order ${p.orderNumber} (${p.discountAmount}). View: ${p.manageUrl || ''}`,
      };

    case EmailTemplate.PROMO_CAMPAIGN_MODERATED:
      return {
        subject: `Admin Notice: Campaign "${p.campaignName}" ${p.actionLabel}`,
        html: `<h2>Campaign Moderation Update</h2><p>Hi ${p.ownerName || 'there'},</p><p>An administrator updated your campaign <strong>${p.campaignName}</strong> (${p.cafeName}): <strong>${p.actionLabel}</strong>.</p>${p.reason ? `<p><strong>Notes:</strong> ${p.reason}</p>` : ''}<p><a href="${p.manageUrl || '#'}">Manage Promotions</a></p>`,
        text: `Admin updated campaign "${p.campaignName}" (${p.cafeName}): ${p.actionLabel}. ${p.reason || ''} Manage: ${p.manageUrl || ''}`,
      };

    case EmailTemplate.AD_CAMPAIGN_SUBMITTED:
      return {
        subject: `Ad Campaign Submitted for Review: ${p.campaignName} (${p.cafeName})`,
        html: `<h2>Advertising Campaign Submitted</h2><p>Hi ${p.recipientName || 'there'},</p><p>Your advertising campaign <strong>${p.campaignName}</strong> for <strong>${p.cafeName}</strong> targeting <strong>${p.placementName}</strong> (Budget: <strong>${p.budgetAmount}</strong>) has been logged for moderation and billing verification.</p><p><a href="${p.manageUrl || '#'}">Open Advertising Console</a></p>`,
        text: `Ad campaign "${p.campaignName}" (${p.cafeName}) submitted for ${p.placementName} (${p.budgetAmount}). Manage: ${p.manageUrl || ''}`,
      };

    case EmailTemplate.AD_CAMPAIGN_MODERATED:
      return {
        subject: `Advertising Moderation Update: "${p.campaignName}" — ${p.statusLabel}`,
        html: `<h2>Advertising Moderation Decision</h2><p>Hi ${p.ownerName || 'there'},</p><p>Your advertising campaign <strong>${p.campaignName}</strong> (${p.cafeName}) is now <strong>${p.statusLabel}</strong>.</p>${p.reason ? `<p><strong>Notes:</strong> ${p.reason}</p>` : ''}<p><a href="${p.manageUrl || '#'}">Review Campaign Status</a></p>`,
        text: `Ad campaign "${p.campaignName}" (${p.cafeName}) moderation: ${p.statusLabel}. ${p.reason || ''} View: ${p.manageUrl || ''}`,
      };

    case EmailTemplate.AD_CAMPAIGN_ACTIVATED:
      return {
        subject: `Sponsored Ad Now Live: ${p.campaignName} (${p.cafeName})`,
        html: `<h2>Sponsored Campaign Active</h2><p>Hi ${p.ownerName || 'there'},</p><p>Your sponsored campaign <strong>${p.campaignName}</strong> for <strong>${p.cafeName}</strong> is now live on <strong>${p.placementName}</strong> (${p.startAtText} – ${p.endAtText}).</p><p><a href="${p.manageUrl || '#'}">View Live Analytics</a></p>`,
        text: `Sponsored ad "${p.campaignName}" (${p.cafeName}) is now ACTIVE on ${p.placementName} (${p.startAtText} – ${p.endAtText}). View: ${p.manageUrl || ''}`,
      };

    case EmailTemplate.AD_CAMPAIGN_BUDGET_ALERT:
      return {
        subject: `Ad Budget Alert (${p.percentUsed}% Used): ${p.campaignName}`,
        html: `<h2>Advertising Budget Alert</h2><p>Hi ${p.recipientName || 'there'},</p><p>Your sponsored campaign <strong>${p.campaignName}</strong> (${p.cafeName}) has used <strong>${p.percentUsed}%</strong> of its budget (${p.spentAmount} / ${p.budgetAmount}).</p><p><a href="${p.manageUrl || '#'}">Manage Campaign Budget</a></p>`,
        text: `Ad budget alert for "${p.campaignName}" (${p.cafeName}): ${p.percentUsed}% used (${p.spentAmount} / ${p.budgetAmount}). Manage: ${p.manageUrl || ''}`,
      };

    case EmailTemplate.AD_CAMPAIGN_EXPIRED:
      return {
        subject: `Ad Campaign Completed: ${p.campaignName} (${p.cafeName})`,
        html: `<h2>Advertising Campaign Ended</h2><p>Hi ${p.ownerName || 'there'},</p><p>Your sponsored campaign <strong>${p.campaignName}</strong> (${p.cafeName}) has ended.</p><p><strong>Verified Impressions:</strong> ${p.impressions ?? 0} &middot; <strong>Verified Clicks:</strong> ${p.clicks ?? 0} &middot; <strong>Spend:</strong> ${p.spentAmount}</p><p><a href="${p.manageUrl || '#'}">View Final Report</a></p>`,
        text: `Ad campaign "${p.campaignName}" (${p.cafeName}) ended: ${p.impressions ?? 0} impressions, ${p.clicks ?? 0} clicks, ${p.spentAmount} spent. Report: ${p.manageUrl || ''}`,
      };

    case EmailTemplate.AD_PAYMENT_UPDATED:
      return {
        subject: `Advertising Invoice ${p.invoiceNumber}: ${p.statusLabel}`,
        html: `<h2>Advertising Billing Update</h2><p>Hi ${p.recipientName || 'there'},</p><p>Invoice <strong>${p.invoiceNumber}</strong> for <strong>${p.campaignName}</strong> (${p.cafeName}, Amount: <strong>${p.amount}</strong>) is now <strong>${p.statusLabel}</strong>.</p>${p.reason ? `<p><strong>Details:</strong> ${p.reason}</p>` : ''}<p><a href="${p.manageUrl || '#'}">View Billing & Invoices</a></p>`,
        text: `Ad invoice ${p.invoiceNumber} for "${p.campaignName}" (${p.amount}) is ${p.statusLabel}. ${p.reason || ''} View: ${p.manageUrl || ''}`,
      };

    case EmailTemplate.AD_SUSPICIOUS_ACTIVITY:
      return {
        subject: `[Security Alert] Suspicious Ad Activity Detected on "${p.campaignName}"`,
        html: `<h2>Advertising Fraud Protection Alert</h2><p>Hi ${p.recipientName || 'there'},</p><p>Automated quality checks flagged <strong>${p.flaggedCount ?? 0}</strong> suspicious interaction(s) on <strong>${p.campaignName}</strong> (${p.cafeName}). Flagged events are excluded from billing and verified metrics.</p><p><strong>Summary:</strong> ${p.summary}</p><p><a href="${p.manageUrl || '#'}">Inspect Advertising Logs</a></p>`,
        text: `Suspicious ad activity flagged on "${p.campaignName}" (${p.cafeName}): ${p.flaggedCount ?? 0} events. ${p.summary} View: ${p.manageUrl || ''}`,
      };

    case EmailTemplate.ANALYTICS_SCHEDULED_REPORT:
      return {
        subject: `Scheduled BI Report Ready: ${p.scheduleName} (${p.periodLabel})`,
        html: `<h2>Scheduled Analytics Report Ready</h2><p>Hi ${p.recipientName || 'there'},</p><p>Your scheduled report <strong>${p.scheduleName}</strong> (${p.scopeLabel}) for <strong>${p.periodLabel}</strong> has been generated in <strong>${p.format}</strong> format.</p><p>${p.summaryLine || ''}</p><p><a href="${p.downloadUrl || '#'}">View &amp; Download in Analytics Dashboard</a></p>`,
        text: `Scheduled report "${p.scheduleName}" (${p.scopeLabel}, ${p.periodLabel}) is ready in ${p.format}. ${p.summaryLine || ''} Open: ${p.downloadUrl || ''}`,
      };

    case EmailTemplate.ORG_MEMBER_INVITED:
      return {
        subject: `Invitation to Join ${p.organizationName} on CafeFinder`,
        html: `<h2>Organization Team Invitation</h2><p>Hello,</p><p><strong>${p.inviterName}</strong> has invited you (<strong>${p.recipientEmail}</strong>) to join <strong>${p.organizationName}</strong> as <strong>${p.roleLabel}</strong>.</p><p><strong>Branch Scope:</strong> ${p.branchSummary}<br/><strong>Expires:</strong> ${p.expiresAtText}</p><p><a href="${p.acceptUrl || '#'}">Accept Invitation</a></p>`,
        text: `${p.inviterName} invited you (${p.recipientEmail}) to join ${p.organizationName} as ${p.roleLabel} (${p.branchSummary}). Expires: ${p.expiresAtText}. Accept: ${p.acceptUrl || ''}`,
      };

    case EmailTemplate.ORG_STATUS_UPDATED:
      return {
        subject: `Organization Status Update: ${p.organizationName} (${p.statusLabel})`,
        html: `<h2>Organization Status Updated</h2><p>Hi ${p.recipientName || 'there'},</p><p>Your organization <strong>${p.organizationName}</strong> status is now <strong>${p.statusLabel}</strong>.</p>${p.reason ? `<p><strong>Details:</strong> ${p.reason}</p>` : ''}<p><a href="${p.manageUrl || '#'}">Open Organization Console</a></p>`,
        text: `Organization "${p.organizationName}" status is now ${p.statusLabel}. ${p.reason || ''} Manage: ${p.manageUrl || ''}`,
      };

    case EmailTemplate.ORG_TRANSFER_UPDATED:
      return {
        subject: `Inventory Transfer ${p.transferNumber}: ${p.statusLabel}`,
        html: `<h2>Branch Inventory Transfer Update</h2><p>Hi ${p.recipientName || 'there'},</p><p>Transfer <strong>${p.transferNumber}</strong> (${p.sourceBranchName} &rarr; ${p.destinationBranchName}) in <strong>${p.organizationName}</strong> is now <strong>${p.statusLabel}</strong>.</p><p><a href="${p.manageUrl || '#'}">Inspect Inventory Transfer</a></p>`,
        text: `Transfer ${p.transferNumber} (${p.sourceBranchName} -> ${p.destinationBranchName}) is ${p.statusLabel}. Manage: ${p.manageUrl || ''}`,
      };

    case EmailTemplate.WORKFORCE_SHIFT_PUBLISHED:
      return {
        subject: `New Shift Published: ${p.cafeName} (${p.shiftDateText})`,
        html: `<h2>Your Shift Schedule Is Published</h2><p>Hi ${p.recipientName || 'there'},</p><p>A shift at <strong>${p.cafeName}</strong> has been published for <strong>${p.shiftDateText}</strong> (${p.timeWindowText}) as <strong>${p.jobTitleLabel}</strong>.</p><p><a href="${p.scheduleUrl || '#'}">View My Schedule</a></p>`,
        text: `Shift published at ${p.cafeName}: ${p.shiftDateText} (${p.timeWindowText}) as ${p.jobTitleLabel}. View: ${p.scheduleUrl || ''}`,
      };

    case EmailTemplate.WORKFORCE_SHIFT_UPDATED:
      return {
        subject: `Shift ${p.actionLabel}: ${p.cafeName} (${p.shiftDateText})`,
        html: `<h2>Shift Schedule Updated</h2><p>Hi ${p.recipientName || 'there'},</p><p>Your shift at <strong>${p.cafeName}</strong> on <strong>${p.shiftDateText}</strong> (${p.timeWindowText}) was <strong>${p.actionLabel}</strong>.</p>${p.reason ? `<p><strong>Notes:</strong> ${p.reason}</p>` : ''}<p><a href="${p.scheduleUrl || '#'}">Open My Schedule</a></p>`,
        text: `Shift at ${p.cafeName} on ${p.shiftDateText} (${p.timeWindowText}) was ${p.actionLabel}. ${p.reason || ''} View: ${p.scheduleUrl || ''}`,
      };

    case EmailTemplate.WORKFORCE_LEAVE_UPDATED:
      return {
        subject: `Leave Request ${p.statusLabel}: ${p.organizationName}`,
        html: `<h2>Leave Request Update</h2><p>Hi ${p.recipientName || 'there'},</p><p>Your <strong>${p.leaveType}</strong> leave request (${p.periodText}) in <strong>${p.organizationName}</strong> is now <strong>${p.statusLabel}</strong>.</p>${p.reviewerNotes ? `<p><strong>Notes:</strong> ${p.reviewerNotes}</p>` : ''}<p><a href="${p.leaveUrl || '#'}">View Leave Requests</a></p>`,
        text: `Leave request (${p.leaveType}, ${p.periodText}) in ${p.organizationName} is ${p.statusLabel}. ${p.reviewerNotes || ''} View: ${p.leaveUrl || ''}`,
      };

    case EmailTemplate.WORKFORCE_SWAP_UPDATED:
      return {
        subject: `Shift Swap ${p.statusLabel}: ${p.cafeName}`,
        html: `<h2>Shift Swap Update</h2><p>Hi ${p.recipientName || 'there'},</p><p><strong>${p.actorName}</strong> updated a shift swap at <strong>${p.cafeName}</strong> (${p.shiftSummary}): <strong>${p.statusLabel}</strong>.</p>${p.note ? `<p><strong>Notes:</strong> ${p.note}</p>` : ''}<p><a href="${p.swapsUrl || '#'}">View Shift Swaps</a></p>`,
        text: `${p.actorName} updated shift swap (${p.shiftSummary}) at ${p.cafeName}: ${p.statusLabel}. ${p.note || ''} View: ${p.swapsUrl || ''}`,
      };

    case EmailTemplate.WORKFORCE_ATTENDANCE_CORRECTION_UPDATED:
      return {
        subject: `Attendance Correction ${p.statusLabel}: ${p.cafeName}`,
        html: `<h2>Attendance Correction Update</h2><p>Hi ${p.recipientName || 'there'},</p><p>Your attendance correction request at <strong>${p.cafeName}</strong> (${p.correctionPeriodText}) has been <strong>${p.statusLabel}</strong>.</p>${p.reviewerNotes ? `<p><strong>Notes:</strong> ${p.reviewerNotes}</p>` : ''}<p><a href="${p.attendanceUrl || '#'}">View Attendance Logs</a></p>`,
        text: `Attendance correction (${p.correctionPeriodText}) at ${p.cafeName} is ${p.statusLabel}. ${p.reviewerNotes || ''} View: ${p.attendanceUrl || ''}`,
      };

    case EmailTemplate.WORKFORCE_ANNOUNCEMENT:
      return {
        subject: `Team Announcement (${p.scopeLabel}): ${p.title}`,
        html: `<h2>New Staff Announcement</h2><p>Hi ${p.recipientName || 'there'},</p><p>A new announcement in <strong>${p.organizationName}</strong> (${p.scopeLabel}) has been posted: <strong>${p.title}</strong>.</p>${p.requiresAck ? '<p>Please open the Staff Portal to acknowledge reading this notice.</p>' : ''}<p><a href="${p.announcementsUrl || '#'}">Read Announcement</a></p>`,
        text: `Announcement (${p.scopeLabel}) in ${p.organizationName}: ${p.title}. ${p.requiresAck ? 'Acknowledgement required. ' : ''}Open: ${p.announcementsUrl || ''}`,
      };

    case EmailTemplate.PROCUREMENT_PO_APPROVAL_NEEDED:
      return {
        subject: `PO Approval Needed: ${p.poNumber} (${p.supplierName})`,
        html: `<h2>Purchase Order Pending Approval</h2><p>Hi ${p.recipientName || 'there'},</p><p><strong>${p.submittedByName}</strong> submitted purchase order <strong>${p.poNumber}</strong> for supplier <strong>${p.supplierName}</strong> in <strong>${p.organizationName}</strong> totaling <strong>${p.grandTotalText}</strong>.</p><p><a href="${p.poUrl || '#'}">Review &amp; Decide PO</a></p>`,
        text: `PO ${p.poNumber} (${p.supplierName}, ${p.grandTotalText}) submitted by ${p.submittedByName} in ${p.organizationName} is awaiting approval: ${p.poUrl || ''}`,
      };

    case EmailTemplate.PROCUREMENT_PO_APPROVED:
      return {
        subject: `PO Approved: ${p.poNumber} (${p.supplierName})`,
        html: `<h2>Purchase Order Approved</h2><p>Hi ${p.recipientName || 'there'},</p><p>Purchase order <strong>${p.poNumber}</strong> (${p.supplierName}, <strong>${p.grandTotalText}</strong>) for <strong>${p.organizationName}</strong> was approved by ${p.approverName}.</p><p><a href="${p.poUrl || '#'}">Open Purchase Order</a></p>`,
        text: `PO ${p.poNumber} (${p.supplierName}, ${p.grandTotalText}) was approved by ${p.approverName}. Open: ${p.poUrl || ''}`,
      };

    case EmailTemplate.PROCUREMENT_PO_REJECTED:
      return {
        subject: `PO Rejected: ${p.poNumber} (${p.supplierName})`,
        html: `<h2>Purchase Order Rejected</h2><p>Hi ${p.recipientName || 'there'},</p><p>Purchase order <strong>${p.poNumber}</strong> (${p.supplierName}) was rejected by ${p.reviewerName}.</p><p><strong>Reason:</strong> ${p.reason || 'No reason provided'}</p><p><a href="${p.poUrl || '#'}">Inspect Purchase Order</a></p>`,
        text: `PO ${p.poNumber} (${p.supplierName}) was rejected by ${p.reviewerName}. Reason: ${p.reason || ''}. Open: ${p.poUrl || ''}`,
      };

    case EmailTemplate.PROCUREMENT_PO_SENT_TO_SUPPLIER:
      return {
        subject: `Purchase Order ${p.poNumber} from ${p.organizationName}`,
        html: `<h2>Purchase Order ${p.poNumber}</h2><p>Hello ${p.recipientName || 'Partner'},</p><p>Please find purchase order <strong>${p.poNumber}</strong> issued by <strong>${p.organizationName}</strong>.</p><p><strong>Order Total:</strong> ${p.grandTotalText}<br/><strong>Expected Delivery:</strong> ${p.expectedDeliveryText}<br/><strong>Destination:</strong> ${p.destinationSummary}</p>${p.notes ? `<p><strong>Notes:</strong> ${p.notes}</p>` : ''}`,
        text: `Purchase Order ${p.poNumber} from ${p.organizationName}. Total: ${p.grandTotalText}. Expected delivery: ${p.expectedDeliveryText}. Destination: ${p.destinationSummary}. ${p.notes || ''}`,
      };

    case EmailTemplate.PROCUREMENT_GOODS_RECEIVED:
      return {
        subject: `Goods Receipt ${p.receiptNumber} Confirmed (${p.poNumber})`,
        html: `<h2>Goods Receipt Confirmed</h2><p>Hi ${p.recipientName || 'there'},</p><p>Receipt <strong>${p.receiptNumber}</strong> for PO <strong>${p.poNumber}</strong> at <strong>${p.branchName}</strong> (${p.organizationName}) confirmed <strong>${p.receivedUnits}</strong> unit(s) into inventory.</p>${p.hasDiscrepancy ? '<p><strong>Notice:</strong> Damaged, rejected, missing, or over-delivered quantities were flagged on this receipt.</p>' : ''}<p><a href="${p.receivingUrl || '#'}">View Goods Receipt</a></p>`,
        text: `Receipt ${p.receiptNumber} for PO ${p.poNumber} at ${p.branchName} confirmed ${p.receivedUnits} unit(s). ${p.hasDiscrepancy ? 'Discrepancies flagged. ' : ''}View: ${p.receivingUrl || ''}`,
      };

    default:
      return {
        subject: 'Notification from CafeFinder',
        html: `<p>You have a new notification from CafeFinder.</p>`,
        text: 'You have a new notification from CafeFinder.',
      };
  }
}
