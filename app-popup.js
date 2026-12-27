/// Smart Device-Aware App Download Popup (100% Reliable Built-in QR Generator)
(function initMjdAppPopup() {
    const showPopup = () => {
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
