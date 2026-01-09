const express = require('express')
const router = express.Router()
const { mockAuth } = require('../middleware/auth')
const { getDB } = require('../db/init')

// Development endpoint - returns mock user data
router.post('/telegram', mockAuth, async (req, res) => {
    try {
        const user = req.telegramUser
        const db = getDB()

        // Check if user exists in database
        db.get(
            'SELECT * FROM users WHERE telegram_id = ?',
            [user.id],
            (err, existingUser) => {
                if (err) {
                    console.error('Database error:', err)
                    return res.status(500).json({ error: 'Database error' })
                }

                if (existingUser) {
                    // Update last seen
                    db.run(
                        'UPDATE users SET last_seen = CURRENT_TIMESTAMP WHERE telegram_id = ?',
                        [user.id]
                    )
                    return res.json({
                        success: true,
                        user: {
                            id: existingUser.id,
                            telegramId: existingUser.telegram_id,
                            firstName: existingUser.first_name,
                            lastName: existingUser.last_name,
                            username: existingUser.username,
                            points: existingUser.points,
                            tonBalance: existingUser.ton_balance
                        },
                        isNew: false
                    })
                } else {
                    // Create new user
                    db.run(
                        `INSERT INTO users (
              telegram_id, first_name, last_name, username,
              language_code, is_premium, points, ton_balance
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            user.id,
                            user.firstName,
                            user.lastName || '',
                            user.username || '',
                            user.languageCode || 'en',
                            user.isPremium ? 1 : 0,
                            100, // Starting points
                            5.0 // Starting TON balance
                        ],
                        function (err) {
                            if (err) {
                                console.error('Error creating user:', err)
                                return res.status(500).json({ error: 'Failed to create user' })
                            }

                            // Create season stats for new user
                            db.run(
                                `INSERT INTO season_stats (
                  user_id, season_number, points, volume_ton,
                  items_bought, items_sold, referrals, tasks_completed
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                                [
                                    this.lastID,
                                    2, // Current season
                                    100,
                                    0,
                                    0,
                                    0,
                                    0,
                                    0
                                ]
                            )

                            res.json({
                                success: true,
                                user: {
                                    id: this.lastID,
                                    telegramId: user.id,
                                    firstName: user.firstName,
                                    lastName: user.lastName,
                                    username: user.username,
                                    points: 100,
                                    tonBalance: 5.0
                                },
                                isNew: true
                            })
                        }
                    )
                }
            }
        )
    } catch (error) {
        console.error('Auth error:', error)
        res.status(500).json({ error: 'Internal server error' })
    }
})

// Logout endpoint
router.post('/logout', (req, res) => {
    res.json({ success: true, message: 'Logged out successfully' })
})

module.exports = router