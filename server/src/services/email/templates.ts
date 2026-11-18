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

    default:
      return {
        subject: 'Notification from CafeFinder',
        html: `<p>You have a new notification from CafeFinder.</p>`,
        text: 'You have a new notification from CafeFinder.',
      };
  }
}
