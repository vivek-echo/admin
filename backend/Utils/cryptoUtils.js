const crypto = require('crypto');

// Algorithm and settings
const ALGORITHM = 'aes-256-cbc';
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY; // Must be 32 bytes
const IV_LENGTH = 16; // Initialization vector length

const encrypt = (text) => {
    // 1. Generate a random Initialization Vector (IV) for this specific encryption
    const iv = crypto.randomBytes(IV_LENGTH);
    
    // 2. Create the cipher using your secret key and the random IV
    const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY), iv);
    
    // 3. Encrypt the text
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    // 4. Return the IV and the encrypted data joined by a colon. 
    // You must save the IV alongside the data to decrypt it later!
    return iv.toString('hex') + ':' + encrypted;
};

const decrypt = (encryptedData) => {
    // 1. Split the IV and the encrypted text
    const textParts = encryptedData.split(':');
    const iv = Buffer.from(textParts.shift(), 'hex');
    const encryptedText = textParts.join(':');
    
    // 2. Create the decipher using the SAME key and the extracted IV
    const decipher = crypto.createDecipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY), iv);
    
    // 3. Decrypt the text
    let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
};

module.exports = {
    encrypt,
    decrypt
};