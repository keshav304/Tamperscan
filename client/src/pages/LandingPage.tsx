import { Link } from 'react-router-dom';

export default function LandingPage() {
  return (
    <>
      {/* Hero Section */}
      <section className="max-w-[1200px] mx-auto w-full px-6 md:px-10 py-16 md:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="flex flex-col gap-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 w-fit">
              <span className="material-symbols-outlined text-primary text-sm">verified_user</span>
              <span className="text-primary text-xs font-bold uppercase tracking-wider">Browser-Based Analysis</span>
            </div>
            <div className="flex flex-col gap-4">
              <h1 className="text-slate-900 dark:text-slate-100 text-4xl md:text-6xl font-black leading-tight tracking-tight">
                Check if a PDF was Edited or Tampered
              </h1>
              <p className="text-slate-600 dark:text-slate-400 text-lg md:text-xl font-normal leading-relaxed max-w-[540px]">
                Run a forensic scan of your PDF directly in your browser. Your files never leave your device, ensuring 100% privacy and security.
              </p>
            </div>
            <div className="flex flex-wrap gap-4">
              <Link
                to="/scan"
                className="flex min-w-[180px] cursor-pointer items-center justify-center rounded-lg h-14 px-8 bg-primary text-white text-base font-bold tracking-tight hover:shadow-lg hover:shadow-primary/20 transition-all"
              >
                Analyze a PDF
              </Link>
              <a
                href="#how-it-works"
                className="flex min-w-[180px] cursor-pointer items-center justify-center rounded-lg h-14 px-8 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-base font-bold tracking-tight hover:bg-slate-200 dark:hover:bg-slate-700 transition-all border border-slate-200 dark:border-slate-700"
              >
                See How It Works
              </a>
            </div>
          </div>

          {/* Dashboard Preview Card */}
          <div className="relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-primary to-blue-400 rounded-xl blur opacity-25 group-hover:opacity-40 transition duration-1000 group-hover:duration-200" />
            <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-2xl">
              <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <div className="size-3 rounded-full bg-red-400" />
                  <div className="size-3 rounded-full bg-yellow-400" />
                  <div className="size-3 rounded-full bg-green-400" />
                </div>
                <span className="text-xs font-mono text-slate-400 dark:text-slate-500">report_ID_8422.pdf</span>
              </div>
              <div className="p-8">
                <div className="flex flex-col items-center gap-6">
                  <div className="relative size-48">
                    <svg className="size-full" viewBox="0 0 100 100">
                      <circle className="text-slate-100 dark:text-slate-800 stroke-current" cx="50" cy="50" fill="transparent" r="40" strokeWidth="8" />
                      <circle className="text-primary stroke-current" cx="50" cy="50" fill="transparent" r="40" strokeDasharray="251.2" strokeDashoffset="80.3" strokeLinecap="round" strokeWidth="8" />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-4xl font-black text-slate-900 dark:text-slate-100">68</span>
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Tamper Score</span>
                    </div>
                  </div>
                  <div className="w-full space-y-3">
                    <div className="flex justify-between items-center p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800">
                      <span className="text-sm font-medium text-red-700 dark:text-red-400">Structural Anomaly Detected</span>
                      <span className="material-symbols-outlined text-red-500">warning</span>
                    </div>
                    <div className="flex justify-between items-center p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                      <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Metadata Inconsistency</span>
                      <span className="text-xs font-bold text-slate-400 dark:text-slate-500 px-2 py-0.5 rounded border border-slate-300 dark:border-slate-600">HIGH</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Banner */}
      <section className="bg-white dark:bg-slate-900 border-y border-slate-100 dark:border-slate-800">
        <div className="max-w-[1200px] mx-auto px-6 py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="flex items-center gap-4">
              <div className="size-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                <span className="material-symbols-outlined">shield</span>
              </div>
              <div className="flex flex-col">
                <h3 className="text-slate-900 dark:text-slate-100 font-bold">100% Private</h3>
                <p className="text-slate-500 dark:text-slate-400 text-sm">All analysis runs locally</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="size-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                <span className="material-symbols-outlined">lock</span>
              </div>
              <div className="flex flex-col">
                <h3 className="text-slate-900 dark:text-slate-100 font-bold">Encrypted End-to-End</h3>
                <p className="text-slate-500 dark:text-slate-400 text-sm">Files never touch our servers</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="size-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                <span className="material-symbols-outlined">browser_updated</span>
              </div>
              <div className="flex flex-col">
                <h3 className="text-slate-900 dark:text-slate-100 font-bold">Client-Side Logic</h3>
                <p className="text-slate-500 dark:text-slate-400 text-sm">Fast, secure, browser-based</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="max-w-[1200px] mx-auto px-6 py-24">
        <div className="text-center mb-16 space-y-4">
          <h2 className="text-3xl md:text-4xl font-black text-slate-900 dark:text-slate-100">Advanced Forensic Capabilities</h2>
          <p className="text-slate-600 dark:text-slate-400 max-w-[700px] mx-auto">
            Our tool goes beyond simple file viewing, analyzing the deepest structural layers of your documents to find traces of manipulation.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <FeatureCard
            icon="data_object"
            title="Structural Analysis"
            description="Detects anomalies in the PDF file structure, metadata modifications, and PDF version mismatches that indicate tampering."
          />
          <FeatureCard
            icon="text_fields"
            title="Text Verification"
            description="Identifies font inconsistencies, hidden text layers, and character spacing irregularities used to mask original content."
          />
          <FeatureCard
            icon="image_search"
            title="Image Forensics"
            description="Examines embedded images for retouching artifacts, compression anomalies, and EXIF data mismatching."
          />
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="bg-slate-900 text-white py-24">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="text-center mb-20">
            <h2 className="text-3xl md:text-4xl font-black mb-4">How It Works</h2>
            <p className="text-slate-400">Enterprise-grade forensics in four simple steps</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-12 relative">
            <div className="hidden md:block absolute top-12 left-24 right-24 h-px bg-slate-700 z-0" />
            <StepCard icon="upload_file" step="1. Upload" description="Select your PDF file from your local machine." />
            <StepCard icon="memory" step="2. Local Analysis" description="Encrypted processing occurs entirely in-browser." />
            <StepCard icon="psychology" step="3. Detection" description="AI-powered anomaly detection scans for manipulation." />
            <StepCard icon="description" step="4. Report" description="Receive a detailed forensic summary and score." />
          </div>
          <div className="mt-20 text-center">
            <Link
              to="/scan"
              className="inline-block bg-primary text-white font-bold py-4 px-10 rounded-lg hover:scale-105 transition-transform"
            >
              Start Your First Scan
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function FeatureCard({ icon, title, description }: { icon: string; title: string; description: string }) {
  return (
    <div className="bg-white dark:bg-slate-900 p-8 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-primary/50 transition-colors group">
      <div className="size-14 rounded-lg bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300 mb-6 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
        <span className="material-symbols-outlined text-3xl">{icon}</span>
      </div>
      <h3 className="text-xl font-bold mb-3 text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{description}</p>
    </div>
  );
}

function StepCard({ icon, step, description }: { icon: string; step: string; description: string }) {
  return (
    <div className="relative z-10 flex flex-col items-center text-center gap-6">
      <div className="size-24 rounded-full bg-slate-800 border-4 border-slate-900 flex items-center justify-center text-primary shadow-xl">
        <span className="material-symbols-outlined text-4xl">{icon}</span>
      </div>
      <div className="space-y-2">
        <h4 className="text-lg font-bold">{step}</h4>
        <p className="text-sm text-slate-400">{description}</p>
      </div>
    </div>
  );
}
