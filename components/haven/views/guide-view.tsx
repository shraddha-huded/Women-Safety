import { Callout } from '../primitives';

export function GuideView() {
  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Safety Guide &amp; Emergency Resources</h1>
        <p className="page-subtitle">
          Practical preparation steps and honest guidance on using a web companion alongside native phone emergency
          tools.
        </p>
      </div>

      <div className="grid-2">
        <section className="card" aria-labelledby="guide-prep-title">
          <h2 className="card__title" id="guide-prep-title">
            Before You Head Out
          </h2>
          <ol className="guide-list">
            <li>
              <strong>Verify your local emergency numbers:</strong> Emergency numbers differ by country and region. Look
              up and save your local police, medical, transit security, and crisis helpline numbers directly in your
              phone&apos;s contacts.
            </li>
            <li>
              <strong>Add 1–3 trusted contacts in Haven:</strong> Make sure their numbers include the country code so SMS
              handoff works cleanly when traveling.
            </li>
            <li>
              <strong>Install Haven to your home screen:</strong> Adding this PWA makes it quick to open even offline, and
              test Demo Mode once so you know how the countdown and cancel flow feel.
            </li>
            <li>
              <strong>Enable phone-native SOS too:</strong> iOS and Android have built-in hardware Emergency SOS shortcuts
              (power-button sequences) that work from the lock screen—use those alongside Haven.
            </li>
          </ol>
        </section>

        <section className="card" aria-labelledby="guide-numbers-title">
          <h2 className="card__title" id="guide-numbers-title">
            Emergency Numbers Are Region-Specific
          </h2>
          <p className="card__meta" style={{ marginTop: '0.5rem' }}>
            Because Haven runs locally without guessing your jurisdiction, verify the correct emergency number where you
            are:
          </p>
          <ul className="guide-list">
            <li>
              Many European countries &amp; India: <strong>112</strong> (verify local police/women&apos;s helpline numbers
              in your state or city)
            </li>
            <li>
              United States &amp; Canada: <strong>911</strong>
            </li>
            <li>
              United Kingdom: <strong>999</strong> or <strong>112</strong>
            </li>
            <li>
              Australia: <strong>000</strong>
            </li>
            <li>Other regions: check official government or municipal safety directories before traveling.</li>
          </ul>
          <div style={{ marginTop: '1rem' }}>
            <Callout tone="info" title="Immediate danger">
              <p>Always use your device dialer to call local emergency services directly rather than relying on a browser page.</p>
            </Callout>
          </div>
        </section>
      </div>

      <section className="card" aria-labelledby="guide-action-title">
        <h2 className="card__title" id="guide-action-title">
          If You Feel Unsafe While Out
        </h2>
        <div className="grid-2" style={{ marginTop: '0.75rem' }}>
          <div className="fact-box">
            <div className="fact-box__label">1. Move toward visibility</div>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.9375rem' }}>
              Head into an open shop, transit booth, hotel lobby, or well-lit area with staff or other people.
            </p>
          </div>
          <div className="fact-box">
            <div className="fact-box__label">2. Share deliberate status</div>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.9375rem' }}>
              Use <strong>Start SOS Alert</strong> or <strong>Location Sharing</strong> to copy your OpenStreetMap link or
              open an SMS to a trusted contact.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
