<?php
/**
 * PARVEJ GROUP - Official Contact Form Handler
 * Handles Form Processing, Admin Mail to parvejgroupofficial@gmail.com,
 * and Auto-Reply Confirmation Email to the Customer.
 * Founder & CEO: MOHD PARVEJ
 */

// Load Configuration
require_once 'config-email.php';

// Set JSON Response Header
header('Content-Type: application/json');

// CORS Headers
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

// Preflight OPTIONS handler
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    echo json_encode(['success' => true, 'message' => 'Preflight OK']);
    exit;
}

// Reject non-POST requests
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'message' => 'Method not allowed. Use POST to submit.'
    ]);
    exit;
}

// Helper to sanitize string input
function sanitize_input($data) {
    $data = trim($data);
    $data = stripslashes($data);
    $data = htmlspecialchars($data, ENT_QUOTES, 'UTF-8');
    return $data;
}

// Check PHPMailer Availability
$phpMailerAvailable = false;
if (file_exists(__DIR__ . '/vendor/autoload.php')) {
    require __DIR__ . '/vendor/autoload.php';
    $phpMailerAvailable = class_exists('PHPMailer\PHPMailer\PHPMailer');
}

// Sanitize Received Form Fields
$name    = sanitize_input($_POST['name'] ?? '');
$email   = sanitize_input($_POST['email'] ?? '');
$phone   = sanitize_input($_POST['phone'] ?? '');
$subject = sanitize_input($_POST['subject'] ?? 'General Inquiry');
$message = sanitize_input($_POST['message'] ?? '');

// Validate Required Fields
if (empty($name) || empty($email) || empty($phone) || empty($message)) {
    echo json_encode([
        'success' => false,
        'message' => 'Please fill in all required fields (Name, Email, Phone, Message).'
    ]);
    exit;
}

// Validate Email
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    echo json_encode([
        'success' => false,
        'message' => 'Please enter a valid email address.'
    ]);
    exit;
}

// Validate Phone Number
if (strlen(preg_replace('/\D/', '', $phone)) < 10) {
    echo json_encode([
        'success' => false,
        'message' => 'Please enter a valid 10-digit mobile/WhatsApp number.'
    ]);
    exit;
}

// Execute Email Sending
if ($phpMailerAvailable && GMAIL_PASSWORD !== 'your-gmail-app-password-here') {
    sendWithPHPMailer($name, $email, $phone, $subject, $message);
} else {
    sendWithNativeMail($name, $email, $phone, $subject, $message);
}

// =========================================================================
// PHPMailer SMTP Implementation
// =========================================================================
function sendWithPHPMailer($name, $email, $phone, $subject, $message) {
    try {
        $mail = new \PHPMailer\PHPMailer\PHPMailer(true);

        // Server Settings
        $mail->isSMTP();
        $mail->Host       = GMAIL_HOST;
        $mail->SMTPAuth   = true;
        $mail->Username   = GMAIL_USERNAME;
        $mail->Password   = GMAIL_PASSWORD;
        $mail->SMTPSecure = \PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_STARTTLS;
        $mail->Port       = GMAIL_PORT;
        $mail->SMTPOptions = array(
            'ssl' => array(
                'verify_peer'       => false,
                'verify_peer_name'  => false,
                'allow_self_signed' => true
            )
        );

        // Email to Company Admin (parvejgroupofficial@gmail.com)
        $mail->setFrom(GMAIL_USERNAME, COMPANY_NAME);
        $mail->addAddress(FALLBACK_EMAIL, COMPANY_NAME);
        $mail->addReplyTo($email, $name);

        $mail->isHTML(true);
        $mail->Subject = 'New Inquiry Received [' . $subject . '] - ' . COMPANY_NAME;
        $mail->Body    = getAdminEmailHTML($name, $email, $phone, $subject, $message);
        $mail->AltBody = getAdminEmailPlain($name, $email, $phone, $subject, $message);

        $mail->send();

        // Auto-Reply Email to Customer
        $mail->clearAddresses();
        $mail->addAddress($email, $name);
        $mail->Subject = 'We Received Your Message - ' . COMPANY_NAME;
        $mail->Body    = getCustomerConfirmationHTML($name, $subject);
        $mail->AltBody = getCustomerConfirmationPlain($name, $subject);

        $mail->send();

        echo json_encode([
            'success' => true,
            'message' => 'Thank you ' . $name . '! Your message has been received. Our team will contact you shortly.'
        ]);

    } catch (Exception $e) {
        error_log('PHPMailer Error: ' . $e->getMessage());
        sendWithNativeMail($name, $email, $phone, $subject, $message);
    }
}

// =========================================================================
// Native PHP mail() Function Implementation
// =========================================================================
function sendWithNativeMail($name, $email, $phone, $subject, $message) {
    $to           = FALLBACK_EMAIL;
    $adminSubject = 'New Website Inquiry [' . $subject . '] - ' . COMPANY_NAME;
    $adminBody    = getAdminEmailHTML($name, $email, $phone, $subject, $message);

    $headers  = "MIME-Version: 1.0\r\n";
    $headers .= "Content-type: text/html; charset=UTF-8\r\n";
    $headers .= "From: " . COMPANY_NAME . " <noreply@parvejgroup.com>\r\n";
    $headers .= "Reply-To: " . $email . "\r\n";

    // Send email to admin
    @mail($to, $adminSubject, $adminBody, $headers);

    // Auto-Reply email to customer
    $confirmSubject = 'We Received Your Inquiry - ' . COMPANY_NAME;
    $confirmBody    = getCustomerConfirmationHTML($name, $subject);
    $confirmHeaders  = "MIME-Version: 1.0\r\n";
    $confirmHeaders .= "Content-type: text/html; charset=UTF-8\r\n";
    $confirmHeaders .= "From: " . COMPANY_NAME . " <parvejgroupofficial@gmail.com>\r\n";

    @mail($email, $confirmSubject, $confirmBody, $confirmHeaders);

    echo json_encode([
        'success' => true,
        'message' => 'Thank you ' . $name . '! Your inquiry has been received. Our team will contact you shortly.'
    ]);
}

// =========================================================================
// HTML Email Templates
// =========================================================================

function getAdminEmailHTML($name, $email, $phone, $subject, $message) {
    return <<<HTML
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #1e293b; background: #f8fafc; margin: 0; padding: 20px; }
        .card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.1); border: 1px solid #e2e8f0; }
        .header { background: #0b1120; padding: 25px; text-align: center; color: #ffffff; border-bottom: 3px solid #fbbf24; }
        .header h2 { margin: 0; font-size: 22px; color: #38bdf8; }
        .header p { margin: 5px 0 0 0; font-size: 13px; color: #fbbf24; }
        .body { padding: 30px; }
        .field { margin-bottom: 18px; }
        .label { font-size: 12px; font-weight: bold; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; margin-bottom: 4px; }
        .value { font-size: 15px; color: #0f172a; font-weight: 600; padding: 10px 14px; background: #f1f5f9; border-radius: 6px; border-left: 4px solid #38bdf8; }
        .msg-box { font-size: 14px; color: #0f172a; padding: 15px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; white-space: pre-wrap; line-height: 1.7; }
        .footer { padding: 20px; text-align: center; font-size: 12px; color: #94a3b8; background: #0f172a; }
    </style>
</head>
<body>
    <div class="card">
        <div class="header">
            <h2>PARVEJ GROUP - New Inquiry</h2>
            <p>Direct Website Form Submission</p>
        </div>
        <div class="body">
            <div class="field">
                <div class="label">Sender Name:</div>
                <div class="value">{$name}</div>
            </div>
            <div class="field">
                <div class="label">Email Address:</div>
                <div class="value"><a href="mailto:{$email}" style="color: #0284c7;">{$email}</a></div>
            </div>
            <div class="field">
                <div class="label">Mobile / WhatsApp Number:</div>
                <div class="value"><a href="tel:{$phone}" style="color: #0284c7;">{$phone}</a></div>
            </div>
            <div class="field">
                <div class="label">Subject / Service Interest:</div>
                <div class="value">{$subject}</div>
            </div>
            <div class="field">
                <div class="label">Detailed Message:</div>
                <div class="msg-box">{$message}</div>
            </div>
        </div>
        <div class="footer">
            <p style="margin: 0; color: #ffffff;">PARVEJ GROUP</p>
            <p style="margin: 5px 0 0 0;">Nuh, Haryana - 122107 | Phone: +91 7404972405</p>
        </div>
    </div>
</body>
</html>
HTML;
}

function getAdminEmailPlain($name, $email, $phone, $subject, $message) {
    return "PARVEJ GROUP - New Website Inquiry\n" .
           "=========================================\n\n" .
           "Name: {$name}\n" .
           "Email: {$email}\n" .
           "Phone: {$phone}\n" .
           "Subject: {$subject}\n\n" .
           "Message:\n{$message}\n\n" .
           "=========================================\n" .
           "PARVEJ GROUP | +91 7404972405";
}

function getCustomerConfirmationHTML($name, $subject) {
    return <<<HTML
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #1e293b; background: #f8fafc; margin: 0; padding: 20px; }
        .card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.1); border: 1px solid #e2e8f0; }
        .header { background: #0b1120; padding: 25px; text-align: center; color: #ffffff; border-bottom: 3px solid #fbbf24; }
        .header h2 { margin: 0; font-size: 22px; color: #fbbf24; }
        .content { padding: 30px; }
        .info-box { background: #f0f9ff; padding: 18px; border-left: 4px solid #38bdf8; border-radius: 6px; margin: 20px 0; }
        .footer { padding: 20px; text-align: center; font-size: 12px; color: #94a3b8; background: #0f172a; }
    </style>
</head>
<body>
    <div class="card">
        <div class="header">
            <h2>Thank You For Contacting PARVEJ GROUP!</h2>
        </div>
        <div class="content">
            <p>Dear <strong>{$name}</strong>,</p>

            <p>Thank you for reaching out to <strong>PARVEJ GROUP</strong>. We have successfully received your inquiry regarding <strong>{$subject}</strong>.</p>

            <p>Our team will review your message and get back to you directly as soon as possible (typically within 24 hours).</p>

            <div class="info-box">
                <strong style="color: #0369a1; display: block; margin-bottom: 8px;">Direct Contact Credentials:</strong>
                <strong>Phone / WhatsApp:</strong> <a href="tel:+917404972405" style="color: #0284c7;">+91 7404972405</a><br>
                <strong>Email:</strong> <a href="mailto:parvejgroupofficial@gmail.com" style="color: #0284c7;">parvejgroupofficial@gmail.com</a><br>
                <strong>Address:</strong> First Floor, Haji Kader Baksh BDO Market, Nayab Wali Gali, Nuh, Haryana - 122107
            </div>

            <p>Best regards,<br>
            <strong>PARVEJ GROUP Team</strong></p>
        </div>
        <div class="footer">
            <p style="margin: 0; color: #ffffff;">Copyright &copy; 2026 PARVEJ GROUP. All Rights Reserved.</p>
        </div>
    </div>
</body>
</html>
HTML;
}

function getCustomerConfirmationPlain($name, $subject) {
    return "Thank You For Contacting PARVEJ GROUP!\n\n" .
           "Dear {$name},\n\n" .
           "Thank you for reaching out to PARVEJ GROUP. We have received your inquiry regarding {$subject}.\n\n" .
           "Our team will review your message and contact you directly within 24 hours.\n\n" .
           "Contact Info:\n" .
           "Phone/WhatsApp: +91 7404972405\n" .
           "Email: parvejgroupofficial@gmail.com\n" .
           "Address: First Floor, Haji Kader Baksh BDO Market, Nayab Wali Gali, Nuh, Haryana - 122107\n\n" .
           "Best regards,\nPARVEJ GROUP Team";
}

?>
