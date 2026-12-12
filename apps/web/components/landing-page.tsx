"use client";

import {
  ArrowRight,
  Boxes,
  Check,
  CircleDot,
  Code2,
  Copy,
  FolderGit2,
  GitBranch,
  Github,
  LockKeyhole,
  Network,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Brand } from "./brand";
import { ThemeToggle } from "./theme-toggle";

const INSTALL_COMMAND =
  "git clone https://github.com/ParsaBazrpash/insiderepo.git && cd insiderepo && pnpm install && pnpm dev";

export function LandingPage() {
  const router = useRouter();
  const [repository, setRepository] = useState("");
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  const openRepository = () => {
    const value = repository.trim();
    if (!value) return;
    router.push(`/workspace?repository=${encodeURIComponent(value)}`);
  };

  const copyInstall = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_COMMAND);
      setCopyStatus("copied");
    } catch {
      // Clipboard access is denied in some browsers and insecure contexts.
      setCopyStatus("failed");
    }
    window.setTimeout(() => setCopyStatus("idle"), 2400);
  };

  return (
    <main className="landing-page">
      <header className="landing-nav">
        <a href="#top" className="brand-link">
          <Brand />
        </a>
        <nav aria-label="Primary navigation">
          <a href="#features">Features</a>
          <a href="#privacy">Privacy</a>
          <a href="#install">Install</a>
        </nav>
        <div className="landing-nav__actions">
          <ThemeToggle />
          <a
            className="button button--quiet"
            href="https://github.com/ParsaBazrpash/insiderepo"
            target="_blank"
            rel="noreferrer"
          >
            <Github size={16} /> GitHub
          </a>
        </div>
      </header>

      <section className="hero" id="top">
        <div className="hero__glow" aria-hidden="true" />
        <div className="hero__content">
          <span className="hero-kicker">
            <Sparkles size={14} /> Local-first codebase intelligence
          </span>
          <h1>
            See the architecture.
            <br />
            <span>Understand the code.</span>
          </h1>
          <p className="hero-copy">
            InsideRepo turns JavaScript and TypeScript repositories into
            navigable, evidence-backed architecture maps—without executing the
            code or requiring an AI API.
          </p>

          <form
            className="repository-input"
            onSubmit={(event) => {
              event.preventDefault();
              openRepository();
            }}
          >
            <Github size={18} aria-hidden="true" />
            <label className="sr-only" htmlFor="repository-input">
              Public GitHub URL or absolute local repository path
            </label>
            <input
              id="repository-input"
              value={repository}
              onChange={(event) => setRepository(event.target.value)}
              placeholder="https://github.com/owner/repository or /local/path"
            />
            <button className="button button--primary" type="submit">
              Map repository <ArrowRight size={16} />
            </button>
          </form>
          <div className="hero-actions">
            <button
              className="button button--secondary"
              type="button"
              onClick={() => router.push("/workspace?demo=1")}
            >
              <CircleDot size={16} /> Explore the bundled demo
            </button>
            <span>
              <LockKeyhole size={13} /> Local paths never leave this process
            </span>
          </div>
        </div>

        <div
          className="product-preview"
          aria-label="InsideRepo interface preview"
        >
          <div className="preview-chrome">
            <span /> <span /> <span />
            <div>inside-demo / Architecture</div>
            <span className="preview-local">
              <LockKeyhole size={11} /> Local
            </span>
          </div>
          <div className="preview-body">
            <div className="preview-sidebar">
              <div className="preview-search">
                <Search size={12} /> Search repository
              </div>
              {["app", "src", "services", "utils"].map((item, index) => (
                <div
                  className="preview-file"
                  key={item}
                  style={{ paddingLeft: 10 + index * 5 }}
                >
                  <FolderGit2 size={12} /> {item}
                </div>
              ))}
            </div>
            <div className="preview-canvas">
              <svg
                viewBox="0 0 600 300"
                role="img"
                aria-label="Illustrative architecture connections"
              >
                <path d="M155 145 C230 145 220 82 300 82" />
                <path d="M155 145 C230 145 220 215 300 215" />
                <path d="M395 82 C465 82 450 145 515 145" />
                <path d="M395 215 C465 215 450 145 515 145" />
              </svg>
              <PreviewNode
                className="preview-node--indigo"
                icon={<Boxes size={16} />}
                label="src/index.ts"
                meta="Entry point"
                x="8%"
                y="38%"
              />
              <PreviewNode
                icon={<Code2 size={16} />}
                label="users.ts"
                meta="3 symbols"
                x="39%"
                y="14%"
              />
              <PreviewNode
                icon={<GitBranch size={16} />}
                label="server.ts"
                meta="2 routes"
                x="39%"
                y="64%"
              />
              <PreviewNode
                className="preview-node--green"
                icon={<Network size={16} />}
                label="API /users"
                meta="Inferred route"
                x="76%"
                y="38%"
              />
              <div className="preview-label">
                Static illustration of the bundled demo
              </div>
            </div>
            <div className="preview-inspector">
              <span className="eyebrow">SELECTED</span>
              <strong>users.ts</strong>
              <small>src/services/users.ts</small>
              <div className="preview-stat">
                <span>Functions</span>
                <b>2</b>
              </div>
              <div className="preview-stat">
                <span>Dependents</span>
                <b>3</b>
              </div>
              <div className="preview-code">
                <i>12</i> export function
                <br />
                <i>13</i> createUser(name)
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="trust-strip" aria-label="Product principles">
        <span>
          <ShieldCheck size={16} /> Never executes repository code
        </span>
        <span>
          <Network size={16} /> Evidence-backed relationships
        </span>
        <span>
          <Terminal size={16} /> No paid API required
        </span>
        <span>
          <Github size={16} /> Open source
        </span>
      </section>

      <section className="feature-section" id="features">
        <div className="section-heading">
          <span className="eyebrow">FROM REPOSITORY TO MENTAL MODEL</span>
          <h2>Architecture you can navigate, not another static diagram.</h2>
          <p>
            Move from the whole system to exact source evidence without losing
            context.
          </p>
        </div>
        <div className="feature-grid">
          <Feature
            icon={<Network />}
            title="Interactive graph"
            text="Explore modules, files, supported calls, API routes, cycles, and potential change impact."
          />
          <Feature
            icon={<Code2 />}
            title="Source-level evidence"
            text="Every supported relationship links back to its file, line, confidence, and provenance."
          />
          <Feature
            icon={<GitBranch />}
            title="Deterministic analysis"
            text="TypeScript syntax and module resolution come first. Unknown relationships remain unknown."
          />
          <Feature
            icon={<Boxes />}
            title="Monorepo-aware"
            text="Understand workspace packages, entry points, frameworks, aliases, and cross-package imports."
          />
        </div>
      </section>

      <section className="privacy-section" id="privacy">
        <div>
          <span className="eyebrow">PRIVACY BY ARCHITECTURE</span>
          <h2>Your code is not a prompt.</h2>
          <p>
            Local repositories are analyzed by the local Node.js process.
            InsideRepo does not execute project code, invoke package scripts,
            require an account, or send source to an AI provider.
          </p>
          <ul className="check-list">
            <li>
              <Check size={16} /> Bounded, gitignore-aware scanning
            </li>
            <li>
              <Check size={16} /> Binary, generated, dependency, and secret
              filtering
            </li>
            <li>
              <Check size={16} /> Verified, inferred, and unresolved
              relationships stay distinct
            </li>
          </ul>
        </div>
        <div className="privacy-card">
          <LockKeyhole size={26} />
          <strong>Local path workflow</strong>
          <code>/Users/you/code/project</code>
          <div>
            <span>Source upload</span>
            <b>None</b>
          </div>
          <div>
            <span>Authentication</span>
            <b>Not required</b>
          </div>
          <div>
            <span>Repository execution</span>
            <b>Never</b>
          </div>
        </div>
      </section>

      <section className="install-section" id="install">
        <div className="section-heading">
          <span className="eyebrow">RUN LOCALLY</span>
          <h2>Start with the repository you already have.</h2>
          <p>
            InsideRepo is currently an early alpha. Install from source with
            Node.js 20.11+ and pnpm 11.
          </p>
        </div>
        <div className="install-command">
          <Terminal size={18} />
          <code>{INSTALL_COMMAND}</code>
          <button
            className="icon-button"
            type="button"
            onClick={() => void copyInstall()}
            aria-label="Copy installation command"
          >
            {copyStatus === "copied" ? <Check size={16} /> : <Copy size={16} />}
          </button>
          <span className="sr-only" role="status">
            {copyStatus === "copied"
              ? "Installation command copied."
              : copyStatus === "failed"
                ? "Copy failed. Select the command text to copy it manually."
                : ""}
          </span>
        </div>
        <div className="local-instructions">
          <div>
            <span>1</span>
            <strong>Start InsideRepo</strong>
            <code>pnpm dev</code>
          </div>
          <div>
            <span>2</span>
            <strong>Enter an absolute path</strong>
            <code>/path/to/repository</code>
          </div>
          <div>
            <span>3</span>
            <strong>Explore relationships and their evidence</strong>
            <code>http://localhost:3000</code>
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <Brand compact />
        <span>See beyond the code.</span>
        <a href="https://github.com/ParsaBazrpash/insiderepo">
          MIT licensed on GitHub
        </a>
      </footer>
    </main>
  );
}

function Feature({
  icon,
  title,
  text,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
}) {
  return (
    <article className="feature-card">
      <span>{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
    </article>
  );
}

function PreviewNode({
  icon,
  label,
  meta,
  x,
  y,
  className = "",
}: {
  icon: React.ReactNode;
  label: string;
  meta: string;
  x: string;
  y: string;
  className?: string;
}) {
  return (
    <div className={`preview-node ${className}`} style={{ left: x, top: y }}>
      <span>{icon}</span>
      <div>
        <b>{label}</b>
        <small>{meta}</small>
      </div>
    </div>
  );
}
