import { ImageResponse } from 'next/og';

export const alt = 'DigiMarket — AI-Powered Multi-Vendor Digital & Physical Marketplace';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px',
          background: 'linear-gradient(135deg, #020617 0%, #1e1b4b 55%, #0f172a 100%)',
          color: '#f8fafc',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '28px',
              fontWeight: 800,
              color: '#ffffff',
            }}
          >
            D
          </div>
          <div style={{ fontSize: '34px', fontWeight: 800, letterSpacing: '-0.02em' }}>
            DigiMarket
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', maxWidth: '940px' }}>
          <div
            style={{
              fontSize: '56px',
              fontWeight: 800,
              lineHeight: 1.1,
              letterSpacing: '-0.03em',
            }}
          >
            AI-Powered Multi-Vendor Digital &amp; Physical Marketplace
          </div>
          <div style={{ fontSize: '26px', color: '#cbd5e1', lineHeight: 1.4 }}>
            Buy &amp; sell UI kits, SaaS boilerplates, eBooks, courses, and physical goods with
            instant secure downloads and creator storefronts.
          </div>
        </div>

        <div style={{ display: 'flex', gap: '20px', fontSize: '20px', color: '#a5b4fc' }}>
          <span>Instant Downloads</span>
          <span>•</span>
          <span>AI Seller Studio</span>
          <span>•</span>
          <span>Multi-Currency Checkout</span>
          <span>•</span>
          <span>Web &amp; Android App</span>
        </div>
      </div>
    ),
    size
  );
}
