const express = require('express')
const router = express.Router()
const { mockAuth } = require('../middleware/auth')
const { getDB } = require('../db/init')

// Get user's gifts
router.get('/list', mockAuth, async (req, res) => {
    try {
        const userId = req.telegramUser.id
        // #region agent log
        require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:9',message:'Gifts list: userId from req.telegramUser.id',data:{userId:userId,type:'telegram_id'},timestamp:Date.now()})+'\n');
        // #endregion
        const { type = 'received' } = req.query // 'sent' or 'received'
        const db = getDB()
        // #region agent log
        require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:12',message:'Checking internal user id from database',data:{telegramId:userId},timestamp:Date.now()})+'\n');
        // #endregion
        db.get('SELECT id FROM users WHERE telegram_id = ?', [userId], (err, dbUser) => {
            if (err) {
                // #region agent log
                require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:query-check-err',message:'Database user lookup error',data:{telegramId:userId,err:err.message},timestamp:Date.now()})+'\n');
                // #endregion
                console.error('Database error:', err)
                return res.status(500).json({ error: 'Database error' })
            }
            // #region agent log
            require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:query-check',message:'Database user lookup result',data:{telegramId:userId,internalId:dbUser?.id,found:!!dbUser},timestamp:Date.now()})+'\n');
            // #endregion

            let query, params
            const internalUserId = dbUser?.id

            if (!internalUserId) {
                // #region agent log
                require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:no-user',message:'User not found in database',data:{telegramId:userId},timestamp:Date.now()})+'\n');
                // #endregion
                return res.status(404).json({ error: 'User not found' })
            }

            // #region agent log
            require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:conversion',message:'Using converted internal user id for query',data:{telegramId:userId,internalId:internalUserId},timestamp:Date.now()})+'\n');
            // #endregion

            if (type === 'sent') {
                query = `
        SELECT 
          g.*,
          i.name as item_name,
          i.image_url as item_image,
          i.price_ton as item_value,
          u.username as receiver_username
        FROM gifts g
        JOIN items i ON g.item_id = i.id
        JOIN users u ON g.receiver_id = u.id
        WHERE g.sender_id = ?
        ORDER BY g.sent_at DESC
      `
                params = [internalUserId]
            } else {
                query = `
        SELECT 
          g.*,
          i.name as item_name,
          i.image_url as item_image,
          i.price_ton as item_value,
          u.username as sender_username
        FROM gifts g
        JOIN items i ON g.item_id = i.id
        JOIN users u ON g.sender_id = u.id
        WHERE g.receiver_id = ?
        ORDER BY g.sent_at DESC
      `
                params = [internalUserId]
            }

            // #region agent log
            require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:query-params',message:'Executing gifts query with params',data:{queryType:type,userId:internalUserId,params:params},timestamp:Date.now()})+'\n');
            // #endregion

            db.all(query, params, (err, gifts) => {
                // #region agent log
                require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:query-result',message:'Gifts query result',data:{err:err?.message,giftsCount:gifts?.length,foundGifts:gifts?.map(g=>({id:g.id,sender_id:g.sender_id,receiver_id:g.receiver_id}))},timestamp:Date.now()})+'\n');
                // #endregion
                if (err) {
                    console.error('Database error:', err)
                    return res.status(500).json({ error: 'Database error' })
                }

                res.json({
                    success: true,
                    gifts: gifts.map(gift => ({
                        id: gift.id,
                        item: {
                            name: gift.item_name,
                            image: gift.item_image,
                            value: gift.item_value
                        },
                        sender: type === 'sent' ? 'You' : gift.sender_username,
                        receiver: type === 'sent' ? gift.receiver_username : 'You',
                        message: gift.message,
                        opened: gift.opened === 1,
                        sentAt: gift.sent_at,
                        openedAt: gift.opened_at
                    }))
                })
            })
        })
    } catch (error) {
        console.error('Gifts list error:', error)
        // #region agent log
        require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:catch',message:'Gifts list error caught',data:{error:error.message,stack:error.stack},timestamp:Date.now()})+'\n');
        // #endregion
        res.status(500).json({ error: 'Internal server error' })
    }
})

// Send a gift
router.post('/send', mockAuth, async (req, res) => {
    try {
        const userId = req.telegramUser.id
        // #region agent log
        require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'B',location:'gifts.js:send:entry',message:'Send gift: userId from req.telegramUser.id',data:{userId:userId,type:'telegram_id',itemId:req.body.itemId,receiverTelegramId:req.body.receiverTelegramId},timestamp:Date.now()})+'\n');
        // #endregion
        const { itemId, receiverTelegramId, message } = req.body

        if (!itemId || !receiverTelegramId) {
            return res.status(400).json({ error: 'Missing required fields' })
        }

        const db = getDB()

        // Get sender's internal user id
        db.get('SELECT id FROM users WHERE telegram_id = ?', [userId], (senderErr, sender) => {
            if (senderErr || !sender) {
                // #region agent log
                require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'B',location:'gifts.js:send:sender-lookup',message:'Sender lookup failed',data:{telegramId:userId,err:senderErr?.message,found:!!sender},timestamp:Date.now()})+'\n');
                // #endregion
                return res.status(404).json({ error: 'Sender not found' })
            }
            // #region agent log
            require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'B',location:'gifts.js:send:sender-converted',message:'Sender internal id converted',data:{telegramId:userId,internalId:sender.id},timestamp:Date.now()})+'\n');
            // #endregion
            const senderInternalId = sender.id

        // Check if user owns the item
        db.get(
            'SELECT * FROM items WHERE id = ? AND owner_id = ?',
            [itemId, senderInternalId],
            (err, item) => {
                // #region agent log
                require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'B',location:'gifts.js:send:item-check',message:'Item ownership check',data:{itemId:itemId,ownerId:senderInternalId,found:!!item,err:err?.message},timestamp:Date.now()})+'\n');
                // #endregion
                if (err) {
                    console.error('Database error:', err)
                    return res.status(500).json({ error: 'Database error' })
                }

                if (!item) {
                    return res.status(404).json({ error: 'Item not found or not owned' })
                }

                // Get receiver user ID
                db.get(
                    'SELECT id FROM users WHERE telegram_id = ?',
                    [receiverTelegramId],
                    (receiverErr, receiver) => {
                        if (receiverErr) {
                            console.error('Database error:', receiverErr)
                            return res.status(500).json({ error: 'Database error' })
                        }

                        if (!receiver) {
                            return res.status(404).json({ error: 'Receiver not found' })
                        }

                        // Transfer item ownership
                        db.run(
                            'UPDATE items SET owner_id = ? WHERE id = ?',
                            [receiver.id, itemId],
                            (updateErr) => {
                                if (updateErr) {
                                    console.error('Update error:', updateErr)
                                    return res.status(500).json({ error: 'Database error' })
                                }

                                // Create gift record
                                const giftId = `gift_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
                                // #region agent log
                                require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'B',location:'gifts.js:send:insert-gift',message:'Inserting gift record',data:{giftId:giftId,senderId:senderInternalId,receiverId:receiver.id,itemId:itemId},timestamp:Date.now()})+'\n');
                                // #endregion
                                db.run(
                                    `INSERT INTO gifts (
                    id, sender_id, receiver_id, item_id, message
                  ) VALUES (?, ?, ?, ?, ?)`,
                                    [giftId, senderInternalId, receiver.id, itemId, message || ''],
                                    (insertErr) => {
                                        if (insertErr) {
                                            // #region agent log
                                            require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'B',location:'gifts.js:send:insert-err',message:'Gift insert error',data:{err:insertErr.message},timestamp:Date.now()})+'\n');
                                            // #endregion
                                            console.error('Insert error:', insertErr)
                                            return res.status(500).json({ error: 'Database error' })
                                        }

                                        // #region agent log
                                        require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'C',location:'gifts.js:send:season-sender',message:'Updating sender season stats',data:{userId:senderInternalId,telegramId:userId},timestamp:Date.now()})+'\n');
                                        // #endregion
                                        // Update sender's season stats
                                        db.run(
                                            `UPDATE season_stats 
                       SET items_sold = items_sold + 1 
                       WHERE user_id = ? AND season_number = 2`,
                                            [senderInternalId],
                                            (seasonErr) => {
                                                // #region agent log
                                                require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'C',location:'gifts.js:send:season-sender-result',message:'Sender season stats update result',data:{userId:senderInternalId,err:seasonErr?.message,changes:this?.changes},timestamp:Date.now()})+'\n');
                                                // #endregion
                                            }
                                        )

                                        // #region agent log
                                        require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'C',location:'gifts.js:send:season-receiver',message:'Updating receiver season stats',data:{userId:receiver.id},timestamp:Date.now()})+'\n');
                                        // #endregion
                                        // Update receiver's season stats
                                        db.run(
                                            `UPDATE season_stats 
                       SET items_bought = items_bought + 1 
                       WHERE user_id = ? AND season_number = 2`,
                                            [receiver.id],
                                            (seasonErr2) => {
                                                // #region agent log
                                                require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'C',location:'gifts.js:send:season-receiver-result',message:'Receiver season stats update result',data:{userId:receiver.id,err:seasonErr2?.message,changes:this?.changes},timestamp:Date.now()})+'\n');
                                                // #endregion
                                            }
                                        )

                                        res.json({
                                            success: true,
                                            giftId,
                                            message: 'Gift sent successfully'
                                        })
                                    }
                                )
                            }
                        )
                    }
                )
            })
        })
    } catch (error) {
        console.error('Send gift error:', error)
        res.status(500).json({ error: 'Internal server error' })
    }
})

// Open a gift
router.post('/:id/open', mockAuth, async (req, res) => {
    try {
        const userId = req.telegramUser.id
        // #region agent log
        require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:open:entry',message:'Open gift: userId from req.telegramUser.id',data:{userId:userId,type:'telegram_id',giftId:req.params.id},timestamp:Date.now()})+'\n');
        // #endregion
        const { id } = req.params
        const db = getDB()

        // Get user's internal id
        db.get('SELECT id FROM users WHERE telegram_id = ?', [userId], (userErr, dbUser) => {
            if (userErr || !dbUser) {
                // #region agent log
                require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:open:user-lookup',message:'User lookup failed for open gift',data:{telegramId:userId,err:userErr?.message},timestamp:Date.now()})+'\n');
                // #endregion
                return res.status(404).json({ error: 'User not found' })
            }
            const internalUserId = dbUser.id
            // #region agent log
            require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:open:user-converted',message:'User internal id converted for open gift',data:{telegramId:userId,internalId:internalUserId},timestamp:Date.now()})+'\n');
            // #endregion

        db.get(
            'SELECT * FROM gifts WHERE id = ? AND receiver_id = ?',
            [id, internalUserId],
            (err, gift) => {
                // #region agent log
                require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:open:gift-check',message:'Gift lookup for opening',data:{giftId:id,receiverId:internalUserId,found:!!gift,err:err?.message},timestamp:Date.now()})+'\n');
                // #endregion
                if (err) {
                    console.error('Database error:', err)
                    return res.status(500).json({ error: 'Database error' })
                }

                if (!gift) {
                    return res.status(404).json({ error: 'Gift not found' })
                }

                if (gift.opened === 1) {
                    return res.status(400).json({ error: 'Gift already opened' })
                }

                // Mark gift as opened
                db.run(
                    'UPDATE gifts SET opened = 1, opened_at = CURRENT_TIMESTAMP WHERE id = ?',
                    [id],
                    (updateErr) => {
                        if (updateErr) {
                            console.error('Update error:', updateErr)
                            return res.status(500).json({ error: 'Database error' })
                        }

                        // #region agent log
                        require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'C',location:'gifts.js:open:update-points',message:'Updating user points and season stats',data:{userId:internalUserId,telegramId:userId},timestamp:Date.now()})+'\n');
                        // #endregion
                        // Add points for opening gift
                        db.run(
                            'UPDATE users SET points = points + 50 WHERE id = ?',
                            [internalUserId],
                            (pointsErr) => {
                                // #region agent log
                                require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'C',location:'gifts.js:open:points-result',message:'Points update result',data:{userId:internalUserId,err:pointsErr?.message,changes:this?.changes},timestamp:Date.now()})+'\n');
                                // #endregion
                            }
                        )

                        // Update season stats
                        db.run(
                            `UPDATE season_stats 
               SET points = points + 50, tasks_completed = tasks_completed + 1 
               WHERE user_id = ? AND season_number = 2`,
                            [internalUserId],
                            (seasonErr) => {
                                // #region agent log
                                require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'C',location:'gifts.js:open:season-result',message:'Season stats update result',data:{userId:internalUserId,err:seasonErr?.message,changes:this?.changes},timestamp:Date.now()})+'\n');
                                // #endregion
                            }
                        )

                        res.json({
                            success: true,
                            pointsAwarded: 50,
                            message: 'Gift opened! You earned 50 points.'
                        })
                    }
                )
            }
        )
        })
    } catch (error) {
        console.error('Open gift error:', error)
        // #region agent log
        require('fs').appendFileSync('.cursor/debug.log', JSON.stringify({sessionId:'debug-session',runId:'run1',hypothesisId:'E',location:'gifts.js:open:catch',message:'Open gift error caught',data:{error:error.message},timestamp:Date.now()})+'\n');
        // #endregion
        res.status(500).json({ error: 'Internal server error' })
    }
})

module.exports = router