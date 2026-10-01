'use client'

import { ArrowRight, GraduationCap, PlayCircle, Search } from 'lucide-react'
import { useState } from 'react'

import { Logo } from '@/components/brand/logo'
import { ProgramCard } from '@/components/public/program-card'
import { SiteHeader } from '@/components/public/site-header'
import { siteConfig } from '@/config/site'
import { publicPrograms } from '@/data/public-programs'

export function LandingPage() {
  const [query, setQuery] = useState('')
  const filtered = publicPrograms.filter((p) => `${p.title} ${p.type}`.toLowerCase().includes(query.toLowerCase()))
  return (
    <div id="top">
      <SiteHeader />
      <main>
        <section className="hero">
          <div className="hero-inner">
            <div className="hero-copy">
              <div className="eyebrow orange-text">
                <span className="eyebrow-dot" /> Learn with purpose
              </div>
              <h1>
                Build the future
                <br />
                <em>you believe in.</em>
              </h1>
              <p>Flexible, career-focused education designed to help ambitious people turn their potential into progress.</p>
              <div className="hero-buttons">
                <a className="button" href="#programs">
                  Find your program <ArrowRight />
                </a>
                <a className="button button-quiet" href="#how-it-works">
                  See how it works <PlayCircle />
                </a>
              </div>
              <div className="hero-proof">
                <div className="avatar-stack">
                  <span>AM</span>
                  <span>SK</span>
                  <span>JO</span>
                  <span>+</span>
                </div>
                <div>
                  <strong>Join 2,500+ learners</strong>
                  <span>building their next chapter</span>
                </div>
              </div>
            </div>
            <div className="hero-visual">
              <div className="hero-ring" />
              <div className="hero-card main-stat">
                <span className="mini-icon">
                  <GraduationCap />
                </span>
                <strong>
                  Learn. Grow.
                  <br />
                  Lead.
                </strong>
                <small>Education for what&apos;s next.</small>
              </div>
              <div className="hero-card completion">
                <span>Course completion</span>
                <strong>84%</strong>
                <div className="mini-progress">
                  <i />
                </div>
              </div>
              <div className="hero-seal">
                <img src={siteConfig.logo} alt="" />
              </div>
            </div>
          </div>
        </section>
        <section className="trust-bar">
          <span>Designed for ambitious learners</span>
          <span>Flexible study</span>
          <span>Expert-led programs</span>
          <span>Career-focused skills</span>
        </section>
        <section className="section programs-section" id="programs">
          <div className="section-heading">
            <div>
              <div className="eyebrow orange-text">Find your direction</div>
              <h2>Programs that move you forward.</h2>
            </div>
            <p>From your first qualification to your next professional milestone, there&apos;s a path for you at PPG.</p>
          </div>
          <div className="program-toolbar">
            <div className="search-field">
              <Search />
              <input placeholder="Search programs" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search programs" />
            </div>
            <div className="filter-tabs">
              <button className="active">All programs</button>
              <button>Bachelor</button>
              <button>Diploma</button>
              <button>Short courses</button>
            </div>
          </div>
          <div className="program-grid">
            {filtered.map((p) => (
              <ProgramCard key={p.slug} program={p} />
            ))}
          </div>
        </section>
        <section className="section feature-section" id="how-it-works">
          <div className="feature-intro">
            <div className="eyebrow orange-text">The PPG difference</div>
            <h2>Education that fits the life you&apos;re building.</h2>
            <p>We make quality education more accessible, more practical, and more connected to the real world.</p>
            <a className="text-link" href="#about">
              Discover PPG <ArrowRight />
            </a>
          </div>
          <div className="steps">
            <div className="step">
              <span>01</span>
              <div>
                <h3>Choose your path</h3>
                <p>Explore programs built around the skills employers value most.</p>
              </div>
            </div>
            <div className="step">
              <span>02</span>
              <div>
                <h3>Learn your way</h3>
                <p>Balance study with life through flexible online learning.</p>
              </div>
            </div>
            <div className="step">
              <span>03</span>
              <div>
                <h3>Make your mark</h3>
                <p>Graduate with the confidence to create meaningful impact.</p>
              </div>
            </div>
          </div>
        </section>
        <section className="cta-section">
          <div>
            <div className="eyebrow">Your next chapter starts here</div>
            <h2>Ready to take the next step?</h2>
            <p>Find a program that matches your ambition and start learning with PPG.</p>
          </div>
          <a className="button button-light" href="#programs">
            Explore programs <ArrowRight />
          </a>
        </section>
      </main>
      <footer id="about">
        <div className="footer-main">
          <Logo />
          <p>
            Practical education for
            <br />a changing world.
          </p>
          <div className="footer-links">
            <div>
              <strong>Explore</strong>
              <a href="#programs">Programs</a>
              <a href="#how-it-works">How it works</a>
            </div>
            <div>
              <strong>Support</strong>
              <a href="#about">Contact us</a>
              <a href="#about">FAQs</a>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 PPG United Premier College</span>
          <span>Built for learners with purpose.</span>
        </div>
      </footer>
    </div>
  )
}
