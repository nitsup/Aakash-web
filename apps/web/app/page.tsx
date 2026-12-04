import { SiteHeader } from "@/components/site-header";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow">A personal space on the web</p>
            <h1 id="hero-title">
              Ideas, projects
              <br />
              <span>and a little curiosity.</span>
            </h1>
            <p className="hero-description">
              A fresh beginning for Aakash Dixit’s website. The next chapter is
              taking shape.
            </p>
            <a className="text-link" href="#about">
              Explore the page <span aria-hidden="true">↓</span>
            </a>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="orbit-core">
              <span>AD</span>
            </div>
            <span className="art-spark spark-one">✳</span>
            <span className="art-spark spark-two">✦</span>
          </div>
        </section>
        <section className="intro" id="about" aria-labelledby="intro-title">
          <p className="eyebrow">The new foundation</p>
          <h2 id="intro-title">Built for what comes next.</h2>
          <p>
            This site is being rebuilt with a modern, responsive foundation.
            More details and interactive features will arrive as the project
            grows.
          </p>
        </section>
      </main>
      <footer className="site-footer">
        <span>© {new Date().getFullYear()} Aakash Dixit</span>
        <span>Made for the next idea.</span>
      </footer>
    </>
  );
}
