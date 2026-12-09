<?php
/**
 * PARVEJ GROUP - Official Email Configuration
 * Founder & CEO: MOHD PARVEJ
 * Headquarters: Nuh, Haryana - 122107
 */

// Gmail SMTP Configuration
$envGmailUsername = getenv('GMAIL_USERNAME') ?: getenv('MAIL_USERNAME');
$envGmailPassword = getenv('GMAIL_APP_PASSWORD') ?: getenv('GMAIL_PASSWORD') ?: getenv('MAIL_PASSWORD');

define('GMAIL_HOST', 'smtp.gmail.com');
define('GMAIL_PORT', 587);
define('GMAIL_USERNAME', $envGmailUsername ?: 'parvejgroupofficial@gmail.com'); // Official Gmail Address
// Google App Password (Generate from Google Account -> Security -> App Passwords)
define('GMAIL_PASSWORD', $envGmailPassword ?: 'your-gmail-app-password-here');

// Fallback email (Admin Inbox)
define('FALLBACK_EMAIL', 'parvejgroupofficial@gmail.com');

// Official Company Details
define('COMPANY_NAME', 'PARVEJ GROUP');
define('COMPANY_FOUNDER', 'MOHD PARVEJ');
define('COMPANY_PHONE', '+91 7404972405');
define('COMPANY_EMAIL', 'parvejgroupofficial@gmail.com');
define('COMPANY_ADDRESS', 'First Floor, Haji Kader Baksh BDO Market, Nayab Wali Gali, City/Town: Nuh, District: Nuh, State: Haryana, PIN Code: 122107');

// Logo URL for HTML Emails
define('EMAIL_LOGO_URL', 'https://parvejgroup.com/images/company_logo_clean.png');

?>
