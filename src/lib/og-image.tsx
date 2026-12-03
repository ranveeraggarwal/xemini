import { ImageResponse } from 'next/og';

export const OG_IMAGE_SIZE = {
  width: 1200,
  height: 630,
};

export const OG_IMAGE_ALT =
  'Xemini — Turn public Google Gemini share links into crisp social carousel images for X and Threads';

export function createXeminiOgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#F6F5F1',
          padding: '56px 64px',
          color: '#111315',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Left: Brand & Value Prop */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: 580,
            gap: 22,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
            }}
          >
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
              <defs>
                <linearGradient id="og-g" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#1A56DB" />
                  <stop offset="55%" stopColor="#111315" />
                  <stop offset="100%" stopColor="#9A5B00" />
                </linearGradient>
              </defs>
              <path
                d="M12 1C12 7.075 7.075 12 1 12C7.075 12 12 16.925 12 23C12 16.925 16.925 12 23 12C16.925 12 12 7.075 12 1Z"
                fill="url(#og-g)"
              />
            </svg>
            <div
              style={{
                fontSize: 32,
                fontWeight: 800,
                letterSpacing: '-0.03em',
                color: '#111315',
              }}
            >
              Xemini
            </div>
            <div
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: '#1A56DB',
                background: 'rgba(26, 86, 219, 0.10)',
                padding: '6px 14px',
                borderRadius: 999,
              }}
            >
              Chat → Carousel
            </div>
          </div>

          <div
            style={{
              fontSize: 54,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: '-0.035em',
              color: '#111315',
            }}
          >
            Turn Gemini chats into social slides
          </div>

          <div
            style={{
              fontSize: 22,
              lineHeight: 1.45,
              color: '#4B4F55',
            }}
          >
            Paste any public Google Gemini share link to export crisp 1080px PNG
            carousels for X, Threads, and Instagram.
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 10,
              marginTop: 8,
            }}
          >
            {['1:1 · 4:5 · 16:9', '4 Themes', '2x/3x PNG & ZIP', 'Zero Login'].map(
              (label) => (
                <div
                  key={label}
                  style={{
                    fontSize: 16,
                    fontWeight: 600,
                    color: '#111315',
                    background: '#FFFFFF',
                    border: '1px solid #E3E0D7',
                    padding: '8px 14px',
                    borderRadius: 10,
                  }}
                >
                  {label}
                </div>
              ),
            )}
          </div>
        </div>

        {/* Right: Stylized Gemini Carousel Card Preview */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: 440,
            height: 460,
            background: '#FFFFFF',
            borderRadius: 24,
            border: '1px solid #E3E0D7',
            boxShadow: '0 24px 48px rgba(17, 19, 21, 0.12)',
            padding: '28px 30px',
            justifyContent: 'space-between',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 18,
                fontWeight: 700,
                color: '#1F1F1F',
              }}
            >
              <span>Gemini</span>
              <span style={{ color: '#5E6368', fontWeight: 400 }}>2.5 Pro</span>
            </div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: '#444746',
                background: '#F0F4F9',
                padding: '5px 12px',
                borderRadius: 999,
              }}
            >
              1 / 4
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 18,
            }}
          >
            <div
              style={{
                alignSelf: 'flex-end',
                background: '#E9EEF6',
                color: '#1F1F1F',
                padding: '12px 18px',
                borderRadius: 20,
                fontSize: 17,
                fontWeight: 600,
                maxWidth: '88%',
              }}
            >
              Explain quantum entanglement in one punchy analogy.
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                gap: 12,
                alignItems: 'flex-start',
              }}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 1C12 7.075 7.075 12 1 12C7.075 12 12 16.925 12 23C12 16.925 16.925 12 23 12C16.925 12 12 7.075 12 1Z"
                  fill="#4285F4"
                />
              </svg>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  fontSize: 17,
                  lineHeight: 1.5,
                  color: '#1F1F1F',
                  flex: 1,
                }}
              >
                <div>
                  Imagine two magic coins minted together and mailed to opposite
                  galaxies.
                </div>
                <div style={{ color: '#444746' }}>
                  Neither coin chooses heads or tails until opened—yet the
                  instant you peek at yours, the other always matches its pair.
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderTop: '1px solid rgba(31, 31, 31, 0.08)',
              paddingTop: 14,
              fontSize: 13,
              color: '#747775',
            }}
          >
            <span>xemini.walran.com</span>
            <span>1080 × 1080 · 3x PNG</span>
          </div>
        </div>
      </div>
    ),
    {
      ...OG_IMAGE_SIZE,
    },
  );
}
