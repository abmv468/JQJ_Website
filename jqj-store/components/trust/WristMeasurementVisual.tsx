export default function WristMeasurementVisual() {
  return (
    <section className="wrist-guide" aria-labelledby="wrist-guide-title">
      <div className="wrist-guide-heading">
        <p>Wrist measurement</p>
        <h2 id="wrist-guide-title">Three steps to your fit</h2>
        <p>
          Use a flexible tape, or a strip of paper and a ruler. Measure where
          you normally wear your bracelet.
        </p>
      </div>
      <ol className="wrist-guide-steps">
        <li>
          <figure>
            <svg viewBox="0 0 320 180" aria-hidden="true" focusable="false">
              <path
                className="wrist-guide-fill"
                d="M0 53 C43 55 74 61 108 60 C123 60 136 57 143 48 L156 29 C160 23 166 22 170 26 C175 30 173 35 170 40 L158 58 C173 59 187 55 203 48 L247 30 C254 27 259 29 260 34 C261 38 258 41 253 43 L224 56 L272 44 C279 42 283 45 283 49 C283 53 280 55 275 57 L226 71 L282 64 C289 63 293 66 292 70 C292 74 289 76 283 77 L228 85 L272 86 C279 86 283 89 282 93 C282 97 279 99 274 99 L223 101 C204 104 188 117 168 124 C147 131 131 127 108 121 C73 115 38 117 0 122 Z"
              />
              <path
                className="wrist-guide-tape"
                d="M95 60 C100 50 117 49 126 57 L130 120 C119 130 102 128 97 119 Z"
              />
              <path
                className="wrist-guide-line"
                d="M96 62 C104 69 117 70 127 62 M97 114 C106 121 119 122 129 114 M104 68 L104 76 M111 69 L111 74 M118 69 L118 77 M125 67 L125 72"
              />
              <path
                className="wrist-guide-accent"
                d="M74 42 L91 52 M75 132 L92 123"
              />
            </svg>
            <figcaption>
              <span className="wrist-guide-number">01</span>
              <div>
                <h3>Wrap</h3>
                <p>
                  Wrap the tape or paper around your wrist, close but not tight.
                </p>
              </div>
            </figcaption>
          </figure>
        </li>
        <li>
          <figure>
            <svg viewBox="0 0 320 180" aria-hidden="true" focusable="false">
              <path
                className="wrist-guide-fill"
                d="M0 54 C57 57 87 61 129 63 C176 65 221 58 320 56 L320 125 C240 121 193 116 136 119 C84 122 43 124 0 123 Z"
              />
              <path
                className="wrist-guide-tape"
                d="M82 61 C96 48 124 47 140 60 L143 119 C128 132 98 133 83 120 Z"
              />
              <path
                className="wrist-guide-tape"
                d="M112 88 C155 86 196 89 238 92 L238 110 C194 107 155 105 112 108 Z"
              />
              <path
                className="wrist-guide-line"
                d="M122 91 L122 99 M132 90 L132 96 M142 90 L142 98 M152 90 L152 96"
              />
              <path
                className="wrist-guide-accent"
                d="M176 86 L176 113 M166 76 L176 83 L186 76"
              />
              <circle className="wrist-guide-dot" cx="176" cy="99" r="3" />
            </svg>
            <figcaption>
              <span className="wrist-guide-number">02</span>
              <div>
                <h3>Mark</h3>
                <p>
                  Mark where the ends meet, or note the reading on your tape.
                </p>
              </div>
            </figcaption>
          </figure>
        </li>
        <li>
          <figure>
            <svg viewBox="0 0 320 180" aria-hidden="true" focusable="false">
              <path className="wrist-guide-tape" d="M36 51 H246 V77 H36 Z" />
              <path className="wrist-guide-accent" d="M216 48 V80" />
              <path className="wrist-guide-fill" d="M36 94 H284 V130 H36 Z" />
              <path
                className="wrist-guide-line"
                d="M36 94 V110 M48 94 V103 M60 94 V103 M72 94 V103 M84 94 V110 M96 94 V103 M108 94 V103 M120 94 V103 M132 94 V110 M144 94 V103 M156 94 V103 M168 94 V103 M180 94 V110 M192 94 V103 M204 94 V103 M216 94 V110 M228 94 V103 M240 94 V103 M252 94 V103 M264 94 V110"
              />
              <path
                className="wrist-guide-accent"
                d="M36 85 H216 M36 81 V89 M216 81 V89"
              />
            </svg>
            <figcaption>
              <span className="wrist-guide-number">03</span>
              <div>
                <h3>Measure</h3>
                <p>Lay the paper flat and measure from the end to your mark.</p>
              </div>
            </figcaption>
          </figure>
        </li>
      </ol>
    </section>
  );
}
