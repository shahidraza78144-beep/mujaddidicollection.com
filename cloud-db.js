// Mujaddidi Collection Centralized Cloud Sync & Security Layer
// All sensitive keys & admin credentials are stored securely in Cloudflare Worker
window.MJD_WORKER_URL = 'https://mujaddidi-api.shahidraza78144.workers.dev/';
window.FIREBASE_DB_URL = 'https://mujaddidi-collection-default-rtdb.asia-southeast1.firebasedatabase.app/';

window.CloudDB = {
    getDeviceInfo() {
        const ua = navigator.userAgent;
        let deviceName = 'Desktop / Laptop';
        if (/Android/i.test(ua)) deviceName = 'Android Phone';
        else if (/iPhone|iPad/i.test(ua)) deviceName = 'iPhone / iPad';

        let browser = 'Browser';
        if (/Edg/i.test(ua)) browser = 'Microsoft Edge';
        else if (/Chrome/i.test(ua)) browser = 'Google Chrome';
        else if (/Safari/i.test(ua)) browser = 'Safari';
        else if (/Firefox/i.test(ua)) browser = 'Firefox';

        let id = localStorage.getItem('mjd_device_id');
        if (!id) {
            id = 'DEV_' + Math.random().toString(36).substring(2, 10).toUpperCase();
            localStorage.setItem('mjd_device_id', id);
        }
        return { id, label: `${deviceName} (${browser})` };
    },

    async verifyAdminKey(key) {
        const res = await fetch(window.MJD_WORKER_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'VERIFY_ADMIN', key }),
        });
        return await res.json();
    },

    async sendSecureEmail(templateType, templateParams) {
        const res = await fetch(window.MJD_WORKER_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'SEND_EMAIL',
                templateType,
                template_params: templateParams,
            }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
            throw new Error(data.message || 'Email delivery failed');
        }
        return data;
    },

    async sendEmailOTP(email, userName) {
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        const safeEmailKey = email.toLowerCase().replace(/[^a-z0-9]/g, '_');

        await fetch(`${window.FIREBASE_DB_URL}/storeData/otps/${safeEmailKey}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                otp,
                email: email.toLowerCase(),
                expiresAt: Date.now() + 10 * 60 * 1000,
            }),
        });

        await this.sendSecureEmail('OTP', {
            to_email: email,
            user_name: userName || 'Customer',
            otp_code: otp,
            passcode: otp,
        });
        return true;
    },

    async verifyEmailOTP(email, enteredOtp) {
        const safeEmailKey = email.toLowerCase().replace(/[^a-z0-9]/g, '_');
        try {
            const res = await fetch(`${window.FIREBASE_DB_URL}/storeData/otps/${safeEmailKey}.json`);
            const record = await res.json();
            if (!record || !record.otp) return false;
            if (Date.now() > Number(record.expiresAt)) return false;

            const matched = String(record.otp).trim() === String(enteredOtp).trim();
            if (matched) {
                await fetch(`${window.FIREBASE_DB_URL}/storeData/otps/${safeEmailKey}.json`, {
                    method: 'DELETE',
                });
            }
            return matched;
        } catch {
            return false;
        }
    },
    async syncAll(username) {
        try {
            const res = await fetch(`${window.FIREBASE_DB_URL}/storeData.json`);
            const data = await res.json();
            if (!data) return { users: [], orders: [], products: [], offers: {}, cloudCart: [], activeDevices: [] };

            const users = data.users ? Object.values(data.users) : [];
            const orders = data.orders ? Object.values(data.orders) : [];
            const products = data.products ? Object.values(data.products) : [];
            const offers = data.offers || {};

            let cloudCart = [];
            let activeDevices = [];

            if (username) {
                const key = username.toLowerCase().replace(/[^a-z0-9]/g, '_');
                if (data.carts && data.carts[key]) {
                    cloudCart = data.carts[key];
                }
                if (data.sessions && data.sessions[key]) {
                    activeDevices = Object.values(data.sessions[key]);
                }
            }

            return { users, orders, products, offers, cloudCart, activeDevices, raw: data };
        } catch (err) {
            console.warn('Cloud sync offline, using local fallback:', err);
            return null;
        }
    },

    async saveCart(username, cartItems) {
        if (!username) return;
        const key = username.toLowerCase().replace(/[^a-z0-9]/g, '_');
        try {
            await fetch(`${window.FIREBASE_DB_URL}/storeData/carts/${key}.json`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(cartItems),
            });
        } catch (e) {
            console.warn('Cart sync failed:', e);
        }
    },

    async registerDevice(username) {
        if (!username) return [];
        const key = username.toLowerCase().replace(/[^a-z0-9]/g, '_');
        const dev = this.getDeviceInfo();
        const sessionObj = {
            deviceId: dev.id,
            deviceName: dev.label,
            lastActive: new Date().toLocaleString(),
        };
        try {
            await fetch(`${window.FIREBASE_DB_URL}/storeData/sessions/${key}/${dev.id}.json`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(sessionObj),
            });
            const res = await fetch(`${window.FIREBASE_DB_URL}/storeData/sessions/${key}.json`);
            const sessions = await res.json();
            return sessions ? Object.values(sessions) : [sessionObj];
        } catch (e) {
            return [sessionObj];
        }
    },

    async loginDevice(username) {
        return await this.registerDevice(username);
    },

    async logoutDevice(username, logoutOthersOnly = false) {
        if (!username) return;
        const key = username.toLowerCase().replace(/[^a-z0-9]/g, '_');
        const dev = this.getDeviceInfo();
        try {
            if (logoutOthersOnly) {
                const res = await fetch(`${window.FIREBASE_DB_URL}/storeData/sessions/${key}.json`);
                const sessions = await res.json();
                if (sessions && sessions[dev.id]) {
                    await fetch(`${window.FIREBASE_DB_URL}/storeData/sessions/${key}.json`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ [dev.id]: sessions[dev.id] }),
                    });
                }
            } else {
                await fetch(`${window.FIREBASE_DB_URL}/storeData/sessions/${key}/${dev.id}.json`, {
                    method: 'DELETE',
                });
            }
        } catch (e) {
            console.warn('Logout device error:', e);
        }
    },
    async saveUser(userObj) {
        const key = userObj.username.toLowerCase().replace(/[^a-z0-9]/g, '_');
        await fetch(`${window.FIREBASE_DB_URL}/storeData/users/${key}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(userObj),
        });
    },

    async registerUser(userObj) {
        return await this.saveUser({
            ...userObj,
            createdAt: new Date().toISOString(),
        });
    },

    async saveOrder(orderObj) {
        const key = orderObj.id.replace(/[^a-zA-Z0-9_-]/g, '_');
        await fetch(`${window.FIREBASE_DB_URL}/storeData/orders/${key}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(orderObj),
        });
    },

    async sendOrderEmail(templateParams) {
        return await this.sendSecureEmail('ORDER', templateParams);
    },

    async updateOrderStatus(orderId, status) {
        const key = orderId.replace(/[^a-zA-Z0-9_-]/g, '_');
        await fetch(`${window.FIREBASE_DB_URL}/storeData/orders/${key}/status.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(status),
        });
    },

    async saveProduct(productObj) {
        const key = productObj.id.replace(/[^a-zA-Z0-9_-]/g, '_');
        await fetch(`${window.FIREBASE_DB_URL}/storeData/products/${key}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(productObj),
        });
    },

    async deleteProduct(productId) {
        const key = productId.replace(/[^a-zA-Z0-9_-]/g, '_');
        await fetch(`${window.FIREBASE_DB_URL}/storeData/products/${key}.json`, {
            method: 'DELETE',
        });
    },

    async saveOffers(offersObj) {
        await fetch(`${window.FIREBASE_DB_URL}/storeData/offers.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(offersObj),
        });
    },

    async resolveCustomerFullName(orderObj, recipientEmail = '') {
        try {
            const acctUser = (orderObj?.customer?.accountUser || '').trim().toLowerCase();
            const emailLower = (recipientEmail || orderObj?.customer?.email || '').trim().toLowerCase();

            const res = await fetch(
                'https://mujaddidi-collection-default-rtdb.asia-southeast1.firebasedatabase.app/'
            );
            const usersData = (await res.json()) || {};

            const matchedUser = Object.values(usersData).find(
                (u) =>
                    (acctUser && (u.username || '').trim().toLowerCase() === acctUser) ||
                    (acctUser && (u.email || '').trim().toLowerCase() === acctUser) ||
                    (emailLower && (u.email || '').trim().toLowerCase() === emailLower)
            );

            // 1. Prefer saved Full Name from user profile
            if (matchedUser?.name && matchedUser.name.trim()) {
                return matchedUser.name.trim();
            }
            // 2. Fallback to order recipient name if it differs from login username
            if (
                orderObj?.customer?.name &&
                orderObj.customer.name.trim().toLowerCase() !== acctUser
            ) {
                return orderObj.customer.name.trim();
            }
            // 3. Final fallbacks
            return orderObj?.customer?.name || orderObj?.customer?.accountUser || 'Valued Customer';
        } catch {
            return orderObj?.customer?.name || orderObj?.customer?.accountUser || 'Valued Customer';
        }
    },
};

window.CloudDB.sendOrderConfirmationEmail = async function (orderPayload, recipientEmail) {
    if (!recipientEmail) return;
    const itemsSummary = (orderPayload.items || [])
        .map((i) => `${i.name} (x${i.quantity || 1}) - ₹${Number(i.price || 0) * (i.quantity || 1)}`)
        .join(', ');

    return await window.CloudDB.sendSecureEmail('ORDER', {
        from_name: 'Mujaddidi Collection',
        to_email: recipientEmail,
        email: recipientEmail,
        user_name: orderPayload.customer?.name || orderPayload.customer?.fullName || 'Customer',
        order_id: orderPayload.id || '',
        order_items: itemsSummary,
        order_total: `₹${Number(orderPayload.total || orderPayload.totalAmount || 0).toFixed(2)}`,
        order_status: 'Order Confirmed',
        status_message: 'Thank you for shopping with Mujaddidi Collection! Your order has been confirmed and is being prepared.',
        delivery_address: orderPayload.customer?.address || '',
    });
};

window.CloudDB.sendOrderCancellationEmail = async function (orderPayload, recipientEmail, cancelReason = 'Cancelled') {
    if (!recipientEmail) return;
    const itemsSummary = (orderPayload.items || [])
        .map((i) => `${i.name} (x${i.quantity || 1}) - ₹${Number(i.price || 0) * (i.quantity || 1)}`)
        .join(', ');

    return await window.CloudDB.sendSecureEmail('ORDER', {
        from_name: 'Mujaddidi Collection',
        to_email: recipientEmail,
        email: recipientEmail,
        user_name: orderPayload.customer?.name || orderPayload.customer?.fullName || 'Customer',
        order_id: orderPayload.id || '',
        order_items: itemsSummary,
        order_total: `₹${Number(orderPayload.total || orderPayload.totalAmount || 0).toFixed(2)}`,
        order_status: 'Order Cancelled',
        status_message: `Your order has been cancelled (${cancelReason}). If you have any questions, please contact Mujaddidi Collection support.`,
        delivery_address: orderPayload.customer?.address || '',
    });
};

window.CloudDB.getCart = async function (username) {
    if (!username) return [];
    const key = username.toLowerCase().replace(/[^a-z0-9]/g, '_');
    try {
        const res = await fetch(`${window.FIREBASE_DB_URL}/storeData/carts/${key}.json`);
        const data = await res.json();
        if (!data) return [];
        return Array.isArray(data) ? data : Object.values(data);
    } catch (e) {
        console.warn('getCart failed:', e);
        return [];
    }
};


window.CloudDB.saveOrder = async function (orderObj) {
    const rawId = orderObj.id || orderObj.orderId || `ORD_${Date.now()}`;
    const key = String(rawId).replace(/[^a-zA-Z0-9_-]/g, '_');
    await fetch(`${window.FIREBASE_DB_URL}/storeData/orders/${key}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderObj),
    });
};

window.CloudDB.getDeviceId = function () {
    return window.CloudDB.getDeviceInfo().id;
};


window.CloudDB.logActivity = async function (actor, action, details) {
    try {
        const id = `LOG_${Date.now()}`;
        await fetch(`${window.FIREBASE_DB_URL}/storeData/logs/${id}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id,
                actor,
                action,
                details,
                timestamp: new Date().toLocaleString('en-IN'),
            }),
        });
    } catch { }
};



window.CloudDB.sendOrderConfirmationEmail = async function (orderPayload, recipientEmail) {
    if (!recipientEmail) return;
    const cleanId = String(orderPayload.orderId || orderPayload.id || '').replace(/^#?MJD-/i, '');
    const customerName = orderPayload.customer?.name || orderPayload.customer?.accountUser || 'Customer';
    const itemsSummary =
        orderPayload.itemsDescription ||
        (orderPayload.items || [])
            .map((i) => `${i.name || i.title || 'Product'} (x${i.quantity || 1})`)
            .join(', ') ||
        'Mujaddidi Collection Items';
    const totalAmt = `₹${Number(orderPayload.totalPaid || orderPayload.totalAmount || orderPayload.total || 0).toFixed(2)}`;
    const address = orderPayload.shippingAddress || 'Address on file';
    const subjectLine = `Order Confirmed #MJD-${cleanId} • Mujaddidi Collection`;

    const summaryHtml = `
        <div style="font-family:Arial,sans-serif; padding:12px; border:1px solid #e2e8f0; border-radius:8px; background:#f8fafc;">
            <p style="margin:0 0 6px 0;"><strong>Order ID:</strong> #MJD-${cleanId}</p>
            <p style="margin:0 0 6px 0;"><strong>Items:</strong> ${itemsSummary}</p>
            <p style="margin:0 0 6px 0;"><strong>Total Amount:</strong> ${totalAmt}</p>
            <p style="margin:0;"><strong>Delivery Address:</strong> ${address}</p>
        </div>
    `;

    return await window.CloudDB.sendSecureEmail('ORDER', {
        from_name: 'Mujaddidi Collection',
        to_email: recipientEmail.trim().toLowerCase(),
        to_name: customerName,
        email_subject: subjectLine,
        subject: subjectLine,
        status_message: 'Assalamu Alaikum! Your order has been confirmed and is being prepared.',
        receipt_html: summaryHtml,
        order_id: cleanId,
        order_date: orderPayload.date || new Date().toLocaleDateString('en-IN'),
        payment_method: orderPayload.paymentMethod || 'Cash on Delivery',
        total_amount: totalAmt,
        items_summary: itemsSummary,
        shipping_address: address,
    });
};

window.CloudDB.sendOrderCancelledEmail = async function (orderPayload, recipientEmail, cancelledBy = 'customer') {
    if (!recipientEmail) return;
    const cleanId = String(orderPayload.orderId || orderPayload.id || '').replace(/^#?MJD-/i, '');
    const customerName = orderPayload.customer?.name || orderPayload.customer?.accountUser || 'Customer';
    const itemsSummary =
        orderPayload.itemsDescription ||
        (orderPayload.items || [])
            .map((i) => `${i.name || i.title || 'Product'} (x${i.quantity || 1})`)
            .join(', ') ||
        'Mujaddidi Collection Items';
    const totalAmt = `₹${Number(orderPayload.totalPaid || orderPayload.totalAmount || orderPayload.total || 0).toFixed(2)}`;
    const address = orderPayload.shippingAddress || 'Address on file';
    const subjectLine = `Order Cancelled #MJD-${cleanId} • Mujaddidi Collection`;

    const reasonText =
        cancelledBy === 'admin'
            ? 'Your order has been cancelled by Mujaddidi Collection Admin.'
            : 'Your order has been cancelled as per your request.';

    const summaryHtml = `
        <div style="font-family:Arial,sans-serif; padding:12px; border:1px solid #fecaca; border-radius:8px; background:#fef2f2;">
            <p style="margin:0 0 6px 0;"><strong>Order ID:</strong> #MJD-${cleanId}</p>
            <p style="margin:0 0 6px 0;"><strong>Items:</strong> ${itemsSummary}</p>
            <p style="margin:0 0 6px 0;"><strong>Total Amount:</strong> ${totalAmt}</p>
            <p style="margin:0;"><strong>Status:</strong> ${reasonText}</p>
        </div>
    `;

    return await window.CloudDB.sendSecureEmail('ORDER', {
        from_name: 'Mujaddidi Collection',
        to_email: recipientEmail.trim().toLowerCase(),
        to_name: customerName,
        email_subject: subjectLine,
        subject: subjectLine,
        status_message: reasonText,
        receipt_html: summaryHtml,
        order_id: cleanId,
        order_date: orderPayload.date || new Date().toLocaleDateString('en-IN'),
        payment_method: orderPayload.paymentMethod || 'Cash on Delivery',
        total_amount: totalAmt,
        items_summary: itemsSummary,
        shipping_address: address,
    });
};




/// Smart Device-Aware App Download Popup (100% Reliable Built-in QR Generator)
document.addEventListener('DOMContentLoaded', () => {
    if (window.location.pathname.toLowerCase().includes('admin.html')) return;
    if (sessionStorage.getItem('mjd_app_popup_dismissed') === '1') return;

    const apkUrl = 'https://github.com/shahidraza78144-beep/mujaddidicollection.com/releases/download/v1.2.0/Mujaddidi-Collection-final.apk';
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
            <img src="MJDimages/Logo resized blue lg.png" alt="Mujaddidi Collection" style="width:62px; height:62px; border-radius:12px; object-fit:contain; margin-bottom:8px;">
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
        document.body.appendChild(overlay);
        const closeFn = () => {
            sessionStorage.setItem('mjd_app_popup_dismissed', '1');
            overlay.remove();
        };
        document.getElementById('closeMjdAppPopup').onclick = closeFn;
        document.getElementById('dismissMjdAppPopup').onclick = closeFn;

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
                        correctLevel: QRCode.CorrectLevel.M,
                    });
                }
            };

            if (window.QRCode) {
                renderQR();
            } else {
                const qrScript = document.createElement('script');
                qrScript.src = 'https://cloudflare.com';
                qrScript.onload = renderQR;
                qrScript.onerror = () => {
                    if (box) box.innerHTML = '<span style="font-size:11px; color:red;">QR blocked by network/CSP</span>';
                };
                document.head.appendChild(qrScript);
            }
        }
    }, 1500);




});
