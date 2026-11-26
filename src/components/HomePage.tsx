import { FiBarChart2, FiCheckCircle, FiCoffee, FiHeart, FiMoon, FiShield, FiUsers } from 'react-icons/fi'

const referenceImage = '/manufit-home-group.png'

function Logo() {
  return (
    <a className="home-logo" href="/" aria-label="ManuFit home">
      <span className="home-kettlebell" aria-hidden="true"><i /><b>♥</b></span>
      <span className="home-logo-copy"><strong>ManuFit</strong><small>Better Habits. A Healthier You.</small></span>
    </a>
  )
}

export default function HomePage() {
  return (
    <main className="home-page">
      <header className="home-header">
        <Logo />
        <nav className="home-nav" aria-label="Main navigation">
          <a className="active" href="/">Home</a>
          <a href="/how-it-works">How It Works</a>
          <a href="/about">About</a>
        </nav>
        <div className="home-header-actions">
          <a className="home-login-button" href="/login">Login</a>
          <a className="home-start-button" href="/register">Get Started</a>
        </div>
      </header>

      <section className="home-hero">
        <div className="home-hero-copy">
          <h1>Weight can go up.<br />Weight can go down.<br /><span>What matters is building<br />habits you can live with.</span></h1>
          <p className="home-hero-subtext">We don't just measure progress.<br />We help understand what drives it.</p>
          <a className="home-start-button home-hero-button" href="/register">Get Started <span aria-hidden="true">-&gt;</span></a>
          <p className="home-hero-note">Simple check-ins. Personal guidance. Real change.</p>
          <div className="home-feature-row">
            <div><span className="home-feature-icon nutrition"><FiCoffee /></span><strong>Nutrition<br />Check-in</strong></div>
            <div><span className="home-feature-icon sleep"><FiMoon /></span><strong>Sleep<br />Check-in</strong></div>
            <div><span className="home-feature-icon workout"><FiBarChart2 /></span><strong>Workout<br />Check-in</strong></div>
            <div><span className="home-feature-icon progress"><FiCheckCircle /></span><strong>See Your<br />Progress</strong></div>
          </div>
        </div>
        <div className="home-hero-visual">
          <img src={referenceImage} alt="A diverse group of adults smiling together" />
        </div>
      </section>

      <section className="home-habits-band">
        <div className="home-habits-icon"><FiCheckCircle /></div>
        <div className="home-habits-copy"><p className="home-habits-main-copy">More than 1 in 4 adults in India, and more than 1 in 3 in Kerala, has diabetes or prediabetes. Small daily habits can help, especially with someone to keep you accountable and guide you along the way. ManuFit helps you build healthy habits that support long-term weight management.</p><p className="home-habits-sources">Sources: ICMR-INDIAB-17 (Lancet Diabetes &amp; Endocrinology, 2023); ICMR-INDIAB Kerala (2018–19).</p></div>
      </section>

      <section className="home-trust-row">
        <div><FiShield /><span><strong>Private &amp; Secure</strong><small>Your data stays yours.</small></span></div>
        <div><FiUsers /><span><strong>Personal Support</strong><small>Guidance from a real trainer.</small></span></div>
        <div><FiHeart /><span><strong>A Healthier, Happier You</strong><small>Not just for now, but for life.</small></span></div>
      </section>
    </main>
  )
}
