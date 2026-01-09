const crypto = require('crypto')

// Telegram Bot token from environment
const BOT_TOKEN = process.env.BOT_TOKEN

/**
 * Validate Telegram WebApp initData
 * @param {string} initData - Telegram WebApp initData string
 * @returns {boolean} - True if valid
 */
function validateTelegramInitData(initData) {
    if (!initData || !BOT_TOKEN) return false

    try {
        // Parse initData
        const params = new URLSearchParams(initData)
        const hash = params.get('hash')
        params.delete('hash')

        // Sort parameters alphabetically
        const dataCheckString = Array.from(params.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, value]) => `${key}=${value}`)
            .join('\n')

        // Calculate secret key
        const secretKey = crypto.createHmac('sha256', 'WebAppData')
            .update(BOT_TOKEN)
            .digest()

        // Calculate hash
        const calculatedHash = crypto.createHmac('sha256', secretKey)
            .update(dataCheckString)
            .digest('hex')

        return calculatedHash === hash
    } catch (error) {
        console.error('Error validating initData:', error)
        return false
    }
}

/**
 * Extract user data from initData
 * @param {string} initData - Telegram WebApp initData string
 * @returns {Object|null} - User object or null
 */
function extractUserFromInitData(initData) {
    try {
        const params = new URLSearchParams(initData)
        const userStr = params.get('user')
        if (!userStr) return null

        const user = JSON.parse(userStr)
        return {
            id: user.id,
            firstName: user.first_name,
            lastName: user.last_name || '',
            username: user.username || '',
            languageCode: user.language_code || 'en',
            isPremium: user.is_premium || false
        }
    } catch (error) {
        console.error('Error extracting user:', error)
        return null
    }
}

/**
 * Middleware to validate Telegram auth
 */
function telegramAuth(req, res, next) {
    const initData = req.headers['x-telegram-init-data'] || req.query.initData

    if (!initData) {
        return res.status(401).json({ error: 'Telegram initData required' })
    }

    if (!validateTelegramInitData(initData)) {
        return res.status(401).json({ error: 'Invalid Telegram auth' })
    }

    const user = extractUserFromInitData(initData)
    if (!user) {
        return res.status(401).json({ error: 'Invalid user data' })
    }

    req.telegramUser = user
    next()
}

/**
 * Mock auth for development
 */
function mockAuth(req, res, next) {
    req.telegramUser = {
        id: 123456789,
        firstName: 'John',
        lastName: 'Doe',
        username: 'johndoe',
        languageCode: 'en',
        isPremium: false
    }
    next()
}

module.exports = {
    telegramAuth,
    mockAuth,
    validateTelegramInitData,
    extractUserFromInitData
}