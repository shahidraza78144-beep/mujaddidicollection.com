window.EMAILJS_SERVICE_ID = 'service_tju7vgl';
window.EMAILJS_TEMPLATE_ID = 'template_hw93k99';
window.EMAILJS_ORDER_TEMPLATE_ID = 'template_069yomu';
window.EMAILJS_PUBLIC_KEY = 'oEsfnza8TzSc7dMTy';

// cloud-db.js — Permanent Cloud Vault for GitHub Pages & Local file:/// (Immune to Browser History Clear)
window.FIREBASE_DB_URL = 'https://mujaddidi-collection-default-rtdb.asia-southeast1.firebasedatabase.app/'; // <-- PASTE YOUR FIREBASE URL HERE

window.CloudDB = {
    getDeviceId() {
        let id = localStorage.getItem('mujaddidiDeviceId');
        if (!id) {
            id = 'DEV-' + Math.random().toString(36).substring(2, 10).toUpperCase();
            localStorage.setItem('mujaddidiDeviceId', id);
        }
        return id;
    },

    getDeviceLabel() {
        const ua = navigator.userAgent;
        if (/Android/i.test(ua)) return 'Android Phone';
        if (/iPhone|iPad/i.test(ua)) return 'iPhone / iPad';
        if (/Edg/i.test(ua)) return 'Windows (Edge)';
        if (/Chrome/i.test(ua)) return 'Windows / PC (Chrome)';
        return 'Web Browser';
    },

    safeKey(str) {
        return String(str || '').trim().toLowerCase().replace(/[.#$\[\]\/]/g, '_');
    },

    // Save user's shopping cart to Firebase so Website & Mobile App share the exact same cart
    async saveCart(username, cartItems) {
        if (!username) return;
        const key = this.safeKey(username);
        await fetch(`${window.FIREBASE_DB_URL}/storeData/carts/${key}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cartItems || [])
        });
    },

    // Fetch user's synced shopping cart from Firebase
    async getCart(username) {
        if (!username) return [];
        const key = this.safeKey(username);
        try {
            const res = await fetch(`${window.FIREBASE_DB_URL}/storeData/carts/${key}.json`);
            if (!res.ok) return [];
            const data = await res.json();
            return Array.isArray(data) ? data : (data ? Object.values(data) : []);
        } catch (err) {
            console.warn('Cart fetch error:', err);
            return [];
        }
    },


    // Record every user action permanently in Firebase (never deleted)
    async logActivity(username, action, details = '') {
        if (!username) return;
        const entry = {
            id: 'ACT-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
            username: username,
            action: action, // e.g. 'Registered', 'Logged In', 'Placed Order', 'Cancelled Order', 'Logged Out'
            details: details,
            device: this.getDeviceLabel(),
            time: new Date().toLocaleString('en-IN'),
            timestamp: Date.now()
        };
        await fetch(`${window.FIREBASE_DB_URL}/storeData/activityLog/${entry.id}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(entry)
        });
    },

    // Pull all permanent users, orders, sessions, and activity logs from Firebase
    async syncAll(username = '') {
        try {
            const res = await fetch(`${window.FIREBASE_DB_URL}/storeData.json`);
            if (!res.ok) return { users: [], orders: [], activeDevices: [], allSessions: {}, activityLog: [] };

            const data = (await res.json()) || {};

            // Filter out any null entries & normalize users
            const users = data.users
                ? Object.values(data.users).filter(u => u && u.username)
                : [];

            // Normalize every order so admin.html & account.html always render every row cleanly
            const rawOrders = data.orders ? Object.values(data.orders).filter(Boolean) : [];
            const orders = rawOrders
                .map(o => {
                    const normalizedItems = Array.isArray(o.items)
                        ? o.items
                        : (o.items && typeof o.items === 'object' ? Object.values(o.items) : []);

                    const safeCustomer = (o.customer && typeof o.customer === 'object')
                        ? o.customer
                        : { accountUser: o.accountUser || 'Guest', name: o.customerName || 'Customer' };

                    if (!safeCustomer.accountUser) safeCustomer.accountUser = 'Guest';
                    if (!safeCustomer.name) safeCustomer.name = safeCustomer.accountUser;

                    const fallbackSummary = normalizedItems
                        .map(i => `${i.name || i.title || 'Product'} (x${i.quantity || i.qty || 1})`)
                        .join(', ');

                    return {
                        ...o,
                        orderId: o.orderId || '000000',
                        date: o.date || 'N/A',
                        items: normalizedItems,
                        itemsDescription: o.itemsDescription || fallbackSummary || 'Collection Order',
                        customer: safeCustomer,
                        shippingAddress: o.shippingAddress || o.address || 'Address Not Provided',
                        totalPaid: parseFloat(o.totalPaid || o.totalAmount || 0),
                        totalAmount: parseFloat(o.totalAmount || o.totalPaid || 0),
                        status: o.status || 'Processing'
                    };
                })
                .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

            const activityLog = data.activityLog
                ? Object.values(data.activityLog).filter(Boolean).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
                : [];
            const allSessions = data.sessions || {};

            localStorage.setItem('mujaddidiUsers', JSON.stringify(users));
            localStorage.setItem('storeOrdersDatabaseQueue', JSON.stringify(orders));
            localStorage.setItem('mujaddidiActivityLog', JSON.stringify(activityLog));
            localStorage.setItem('mujaddidiAllSessions', JSON.stringify(allSessions));

            const key = this.safeKey(username);
            const userSessObj = (key && allSessions[key]) ? allSessions[key] : {};
            const activeDevices = Object.values(userSessObj).filter(s => s && s.status === 'Active');

            return { users, orders, activeDevices, allSessions, activityLog };
        } catch (err) {
            console.warn('Cloud sync error:', err);
            return { users: [], orders: [], activeDevices: [], allSessions: {}, activityLog: [] };
        }
    },


    // Save a newly registered user permanently
    async registerUser(userObj) {
        const key = this.safeKey(userObj.username);
        userObj.registeredAt = new Date().toLocaleString('en-IN');
        userObj.accountStatus = 'Registered';
        await fetch(`${window.FIREBASE_DB_URL}/storeData/users/${key}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(userObj)
        });
        await this.logActivity(userObj.username, 'Registered Account', `Email: ${userObj.email}`);
    },

    // Mark device session Active on login (never deletes previous sessions)
    async loginDevice(username) {
        const key = this.safeKey(username);
        const deviceId = this.getDeviceId();
        const now = new Date().toLocaleString('en-IN');

        await fetch(`${window.FIREBASE_DB_URL}/storeData/sessions/${key}/${deviceId}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                deviceId: deviceId,
                deviceName: this.getDeviceLabel(),
                status: 'Active',
                lastActive: now
            })
        });

        await fetch(`${window.FIREBASE_DB_URL}/storeData/users/${key}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accountStatus: 'Active', lastSeen: now })
        });

        await this.logActivity(username, 'Logged In', `Device: ${this.getDeviceLabel()}`);
        const synced = await this.syncAll(username);
        return synced.activeDevices;
    },

    // Mark device as "Logged Out" instead of deleting it so Admin always sees the history
    async logoutDevice(username, logoutOthers = false) {
        const key = this.safeKey(username);
        const deviceId = this.getDeviceId();
        const now = new Date().toLocaleString('en-IN');

        const syncedBefore = await this.syncAll(username);
        const userSessObj = (syncedBefore.allSessions && syncedBefore.allSessions[key]) || {};

        if (logoutOthers) {
            for (const [devKey, devInfo] of Object.entries(userSessObj)) {
                if (devKey !== deviceId) {
                    await fetch(`${window.FIREBASE_DB_URL}/storeData/sessions/${key}/${devKey}.json`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ status: 'Logged Out (Remote)', lastActive: now })
                    });
                }
            }
            await this.logActivity(username, 'Logged Out Other Devices');
        } else {
            await fetch(`${window.FIREBASE_DB_URL}/storeData/sessions/${key}/${deviceId}.json`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: 'Logged Out', lastActive: now })
            });
            await fetch(`${window.FIREBASE_DB_URL}/storeData/users/${key}.json`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ accountStatus: 'Logged Out', lastSeen: now })
            });
            await this.logActivity(username, 'Logged Out', `Device: ${this.getDeviceLabel()}`);
        }

        const syncedAfter = await this.syncAll(username);
        return syncedAfter.activeDevices;
    },

    // Save a new order permanently & log the activity
    async saveOrder(orderPayload) {
        orderPayload.timestamp = Date.now();
        await fetch(`${window.FIREBASE_DB_URL}/storeData/orders/MJD_${orderPayload.orderId}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(orderPayload)
        });
        const user = (orderPayload.customer && orderPayload.customer.accountUser) || 'Guest';
        await this.logActivity(user, 'Placed Order', `Order #MJD-${orderPayload.orderId} (Rs. ${orderPayload.totalPaid})`);
    },

    // Update order status permanently & log the activity
    async updateOrder(orderId, updatedFields, actorName = 'Customer') {
        await fetch(`${window.FIREBASE_DB_URL}/storeData/orders/MJD_${orderId}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedFields)
        });
        await this.logActivity(actorName, 'Updated Order', `Order #MJD-${orderId} → ${updatedFields.status}`);
    },

    async sendEmailOTP(email, name = 'Customer') {
        const cleanEmail = email.trim().toLowerCase();
        const key = this.safeKey(cleanEmail);
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        const expiresAt = Date.now() + 5 * 60 * 1000;

        // 1. Save OTP in Firebase Realtime Database
        await fetch(`${window.FIREBASE_DB_URL}/storeData/otps/${key}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ otp, expiresAt, email: cleanEmail }),
        });

        // 2. Send 6-Digit OTP via EmailJS REST API
        const emailJsUrl = ['https://api.emailjs.com/api/v1.0/email/send']

        const res = await fetch(emailJsUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                service_id: window.EMAILJS_SERVICE_ID,
                template_id: window.EMAILJS_TEMPLATE_ID,
                user_id: window.EMAILJS_PUBLIC_KEY,
                template_params: {
                    to_email: cleanEmail,
                    to_name: name || 'Customer',
                    otp_code: otp,
                },
            }),
        });

        const responseText = await res.text();
        if (!res.ok) {
            throw new Error(`EmailJS (${res.status}): ${responseText}`);
        }

        // 3. Trigger Browser System Notification Banner
        if ('Notification' in window) {
            const perm = await Notification.requestPermission();
            if (perm === 'granted') {
                new Notification('Mujaddidi Collection • Verification OTP', {
                    body: `Your 6-digit OTP (${otp}) has been sent to ${cleanEmail}.`,
                    icon: 'images/Logo resized.png'
                });
            }
        }
        return true;
    },

    async verifyEmailOTP(email, enteredOtp) {
        const cleanEmail = email.trim().toLowerCase();
        const key = this.safeKey(cleanEmail);
        const res = await fetch(`${window.FIREBASE_DB_URL}/storeData/otps/${key}.json`);
        const record = await res.json();

        if (!record || !record.otp) return false;
        if (Date.now() > record.expiresAt) return false;
        if (String(record.otp) !== String(enteredOtp).trim()) return false;

        await fetch(`${window.FIREBASE_DB_URL}/storeData/otps/${key}.json`, { method: 'DELETE' });
        return true;
    },

    async sendOrderConfirmationEmail(order, customerEmail) {
        if (!customerEmail || !customerEmail.includes('@')) return false;

        const cleanId = String(order.orderId).replace(/^#?MJD-/i, '');

        try {
            const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    service_id: window.EMAILJS_SERVICE_ID,
                    template_id: window.EMAILJS_ORDER_TEMPLATE_ID,
                    user_id: window.EMAILJS_PUBLIC_KEY,
                    template_params: {
                        to_email: customerEmail.trim().toLowerCase(),
                        to_name: order.customer?.name || order.customer?.accountUser || 'Customer',
                        email_subject: `Order Confirmed! #MJD-${cleanId} • Mujaddidi Collection`,
                        status_message: 'Thank you for shopping with Mujaddidi Collection! Your order has been placed successfully.',
                        order_id: cleanId,
                        order_date: order.date || new Date().toLocaleDateString('en-IN'),
                        payment_method: order.paymentMethod || 'Cash on Delivery',
                        total_amount: Number(order.totalPaid || order.totalAmount || 0).toFixed(2),
                        items_summary: order.itemsDescription || 'Mujaddidi Collection Items',
                        shipping_address: order.shippingAddress || 'Address on file',
                    },
                }),
            });
            return res.ok;
        } catch (e) {
            console.log('Order confirmation email failed:', e);
            return false;
        }
    },

    async sendOrderCancelledEmail(order, customerEmail, cancelledBy) {
        if (!customerEmail || !customerEmail.includes('@')) return false;

        const cleanId = String(order.orderId).replace(/^#?MJD-/i, '');
        const statusMsg =
            cancelledBy === 'admin'
                ? 'We regret to inform you that your order has been cancelled by Mujaddidi Collection.'
                : 'Your order has been cancelled as per your request.';

        try {
            const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    service_id: window.EMAILJS_SERVICE_ID,
                    template_id: window.EMAILJS_ORDER_TEMPLATE_ID,
                    user_id: window.EMAILJS_PUBLIC_KEY,
                    template_params: {
                        to_email: customerEmail.trim().toLowerCase(),
                        to_name: order.customer?.name || order.customer?.accountUser || 'Customer',
                        email_subject: `Order Cancelled #MJD-${cleanId} • Mujaddidi Collection`,
                        status_message: statusMsg,
                        order_id: cleanId,
                        order_date: order.date || new Date().toLocaleDateString('en-IN'),
                        payment_method: order.paymentMethod || 'Cash on Delivery',
                        total_amount: Number(order.totalPaid || order.totalAmount || 0).toFixed(2),
                        items_summary: order.itemsDescription || 'Mujaddidi Collection Items',
                        shipping_address: order.shippingAddress || 'Address on file',
                    },
                }),
            });
            return res.ok;
        } catch (e) {
            console.log('Order cancellation email failed:', e);
            return false;
        }
    },

    // ... end of your last CloudDB function ...
};

// Auto-Link Footer "Download Our App" (Play Store) Button Across All Pages
document.addEventListener('DOMContentLoaded', () => {
    const apkDownloadUrl = 'https://github.com/shahidraza78144-beep/mujaddidicollection.com/releases/download/v1.0.0/Mujaddidi-Collection.apk';

    document.querySelectorAll('.app-logo img').forEach((img) => {
        const src = (img.getAttribute('src') || '').toLowerCase();
        if (src.includes('play store')) {
            img.style.cursor = 'pointer';
            img.title = 'Download Mujaddidi Collection Android App (.APK)';
            img.onclick = () => {
                window.location.href = apkDownloadUrl;
            };
        }
    });
});

// 2. Link "Privacy Policy" (and "Return Policy") in Useful Links to privacy.html
document.querySelectorAll('.footer-col-3 li').forEach((li) => {
    const text = li.innerText.trim().toLowerCase();
    if (text === 'privacy policy' || text === 'return policy') {
        li.style.cursor = 'pointer';
        li.onclick = () => {
            window.location.href = 'privacy.html';
        };
    }
});

/// Smart Device-Aware App Download Popup (100% Reliable Built-in QR Generator)
(function initMjdAppPopup() {
    const showPopup = () => {
        if (window.location.pathname.toLowerCase().includes('admin.html')) return;
        if (sessionStorage.getItem('mjd_app_popup_dismissed') === '1') return;

        const apkUrl = 'https://github.com/shahidraza78144-beep/mujaddidicollection.com/releases/download/v1.0.0/Mujaddidi-Collection.apk';
        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth <= 768;

        const overlay = document.createElement('div');
        overlay.id = 'mjdAppPromoModal';
        overlay.style.cssText = 'position:fixed; inset:0; background:rgba(5,21,50,0.65); z-index:99999; display:flex; align-items:center; justify-content:center; padding:16px; font-family:Arial,sans-serif;';

        const desktopContent = `
            <div id="mjdQrBox" style="background:#ffffff; border:2px solid #eba345; border-radius:10px; padding:12px; margin:14px auto; width:174px; height:174px; display:flex; align-items:center; justify-content:center;">
                <span style="font-size:11px; color:#666;">Generating QR...</span>
            </div>
            <p style="font-size:13px; color:#333; margin:0 0 14px 0; line-height:1.5;">
                📱 <strong>Scan this QR code with your phone camera</strong> to download the official <strong>Mujaddidi Collection</strong> Android App!
            </p>
            <a href="${apkUrl}" style="display:inline-block; background:#051532; color:#eba345; text-decoration:none; padding:10px 20px; border-radius:6px; font-weight:bold; font-size:13px; margin-bottom:8px;">
                ⬇ Direct Download (.APK)
            </a>
        `;

        const mobileContent = `
            <p style="font-size:13.5px; color:#333; margin:10px 0 16px 0; line-height:1.5;">
                Get <strong>faster performance</strong>, instant order tracking, and exclusive deals on the official <strong>Mujaddidi Collection</strong> Android App!
            </p>
            <a href="${apkUrl}" style="display:block; background:#051532; color:#eba345; text-decoration:none; padding:12px 20px; border-radius:8px; font-weight:bold; font-size:14px; border:1.5px solid #eba345; margin-bottom:10px;">
                📲 Download Official App (.APK)
            </a>
        `;

        overlay.innerHTML = `
            <div style="background:#ffffff; width:100%; max-width:380px; border-radius:14px; padding:22px; text-align:center; box-shadow:0 12px 35px rgba(0,0,0,0.3); border-top:5px solid #eba345; position:relative;">
                <button id="closeMjdAppPopup" aria-label="Close" style="position:absolute; top:10px; right:12px; background:none; border:none; font-size:22px; color:#666; cursor:pointer;">&times;</button>
                <img src="images/Logo resized blue lg.png" alt="Mujaddidi Collection" style="width:62px; height:62px; border-radius:12px; object-fit:contain; margin-bottom:8px;">
                <h3 style="margin:0; color:#051532; font-size:19px;">Mujaddidi Collection App</h3>
                <span style="display:inline-block; background:#e6f4ea; color:#137333; font-size:11px; font-weight:bold; padding:2px 10px; border-radius:12px; margin-top:4px;">⚡ Faster &amp; Smoother Experience</span>
                ${isMobile ? mobileContent : desktopContent}
                <div>
                    <button id="dismissMjdAppPopup" style="background:none; border:none; color:#64748b; font-size:12.5px; text-decoration:underline; cursor:pointer; margin-top:4px;">
                        Continue on Website
                    </button>
                </div>
            </div>
        `;

        setTimeout(() => {
            if (document.getElementById('mjdAppPromoModal')) return;
            document.body.appendChild(overlay);
            const closeFn = () => {
                sessionStorage.setItem('mjd_app_popup_dismissed', '1');
                overlay.remove();
            };
            document.getElementById('closeMjdAppPopup').onclick = closeFn;
            document.getElementById('dismissMjdAppPopup').onclick = closeFn;

            // Render QR Code locally on Desktop/Laptop via QRCode.js
            if (!isMobile) {
                const box = document.getElementById('mjdQrBox');

                const renderQR = () => {
                    if (box && window.QRCode) {
                        box.innerHTML = '';
                        new QRCode(box, {
                            text: apkUrl,
                            width: 150,
                            height: 150,
                            colorDark: '#051532',
                            colorLight: '#ffffff',
                            correctLevel: QRCode.CorrectLevel.M
                        });
                    }
                };

                if (window.QRCode) {
                    renderQR();
                } else {
                    const qrScript = document.createElement('script');
                    qrScript.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
                    qrScript.onload = renderQR;
                    qrScript.onerror = () => {
                        if (box) box.innerHTML = '<span style="font-size:11px; color:red;">QR blocked by network/CSP</span>';
                    };
                    document.head.appendChild(qrScript);
                }
            }
        }, 1500);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', showPopup);
    } else {
        showPopup();
    }
})();
