import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { GameSettings } from '../types/game';

interface SettingsViewProps {
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
}) => {
  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <div className="border-b border-[#2C2822] pb-6">
        <h1 className="font-display text-3xl font-semibold text-[#F4ECE0] sm:text-4xl">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-[#A39887]">
          Tune narration pacing, tabletop dice feedback, and reading comfort.
        </p>
      </div>

      <div className="mt-8 space-y-6">
        {/* Narrative Style */}
        <section className="rounded-xl border border-[#2C2822] bg-[#171512] p-6">
          <h2 className="font-display text-xl font-semibold text-[#F4ECE0]">
            Game Master Prose Style
          </h2>
          <p className="mt-1 text-xs text-[#9E9484]">
            Controls how richly the narrator describes environments and moments.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(['Concise', 'Balanced', 'Atmospheric'] as const).map((style) => (
              <button
                key={style}
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, narrativeStyle: style })
                }
                className={`rounded-lg border px-4 py-3 text-left transition-colors ${
                  settings.narrativeStyle === style
                    ? 'border-[#C99A3B] bg-[#C99A3B]/15 text-[#F4ECE0]'
                    : 'border-[#2C2822] bg-[#11100E] text-[#A39887] hover:border-[#4A4338]'
                }`}
              >
                <p className="text-sm font-medium">{style}</p>
              </button>
            ))}
          </div>
        </section>

        {/* Reading Text Size */}
        <section className="rounded-xl border border-[#2C2822] bg-[#171512] p-6">
          <h2 className="font-display text-xl font-semibold text-[#F4ECE0]">
            Folio Reading Size
          </h2>
          <div className="mt-4 flex gap-3">
            {(['Standard', 'Large'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, readingTextSize: sz })
                }
                className={`rounded-lg border px-5 py-2.5 text-sm font-medium transition-colors ${
                  settings.readingTextSize === sz
                    ? 'border-[#C99A3B] bg-[#C99A3B]/15 text-[#F4ECE0]'
                    : 'border-[#2C2822] bg-[#11100E] text-[#A39887]'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </section>

        {/* Dice & Audio */}
        <section className="rounded-xl border border-[#2C2822] bg-[#171512] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F4ECE0]">
                Dice & Chapter Chime Audio
              </h2>
              <p className="text-xs text-[#9E9484]">
                Plays subtle synthesized dice clicks and chapter chimes.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  diceSoundEnabled: !settings.diceSoundEnabled,
                })
              }
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium ${
                settings.diceSoundEnabled
                  ? 'border-[#C99A3B] bg-[#C99A3B]/15 text-[#F4ECE0]'
                  : 'border-[#322D26] bg-[#11100E] text-[#9E9484]'
              }`}
            >
              {settings.diceSoundEnabled ? (
                <>
                  <Volume2 className="h-4 w-4 text-[#C99A3B]" />
                  Enabled
                </>
              ) : (
                <>
                  <VolumeX className="h-4 w-4" />
                  Muted
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-[#26221D] pt-4">
            <div>
              <h3 className="text-sm font-medium text-[#F4ECE0]">
                Show Polyhedral Dice Widget
              </h3>
              <p className="text-xs text-[#9E9484]">
                Displays the animated d20 roll breakdown above your choices.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  showDiceDetails: !settings.showDiceDetails,
                })
              }
              className={`rounded-lg border px-4 py-2 text-xs font-medium ${
                settings.showDiceDetails
                  ? 'border-[#C99A3B] bg-[#C99A3B]/15 text-[#F4ECE0]'
                  : 'border-[#322D26] bg-[#11100E] text-[#9E9484]'
              }`}
            >
              {settings.showDiceDetails ? 'Visible' : 'Hidden'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
