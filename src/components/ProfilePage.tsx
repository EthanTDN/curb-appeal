import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AVATARS, type AvatarId } from '../data/avatars'
import { PROFILE_PROMPTS, PROFILE_PROMPT_COUNT, findAnswer, findPrompt } from '../data/profilePrompts'
import { LAND_USES, LAND_USE_LABEL, STATUSES } from '../data/schema'
import {
  EXTRAS, EXTRA_LABEL, HEIGHTS, HEIGHT_LABEL, NAME_MAX, NO_PREFERENCES, STAGE_LABEL, displayName, lookingForTags,
  type LookingFor, type PlayerProfile,
} from '../game/profile'
import { OUTCOME_MESSAGE, shareProfile, type ShareOutcome } from '../share/share'
import { useBackCloses, useBackStack } from '../back/BackContext'
import { useSound } from '../sound/SoundContext'
import { AVATAR_BG, Avatar } from './Avatar'
import { retryImport } from '../retryImport'

/**
 * The player's own dating profile: an invitation to make one, the profile, or the editor.
 * `children` (the rest of the You page) show under the first two and step aside for the editor.
 */
/** The code that draws the share image, fetched when someone first shares (afresh after a failure: retryImport.ts). */
const profileCard = retryImport(() => import('../share/profileCard'))

export function ProfilePage({ profile, onSave, onDelete, share = shareProfile, startInEditor = false, children }: {
  profile: PlayerProfile | null
  onSave: (p: PlayerProfile) => void
  onDelete: () => void
  /** Injected in tests. */
  share?: typeof shareProfile
  /** Open on the editor instead of the invitation or the profile. */
  startInEditor?: boolean
  children?: ReactNode
}) {
  const [editing, setEditing] = useState(startInEditor)
  // The phone's Back button leaves the editor the way Cancel does.
  useBackCloses(useBackStack(), () => setEditing(false), editing)
  if (editing) {
    return (
      <ProfileForm
        initial={profile}
        onSave={(p) => {
          onSave(p)
          setEditing(false)
        }}
        onCancel={() => setEditing(false)}
      />
    )
  }
  if (!profile) {
    return (
      <section className="profile-page" aria-labelledby="you-title">
        <h1 id="you-title" className="page-title">You</h1>
        <div className="profile-invite">
          <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
            <circle cx="32" cy="32" r="30" fill="var(--tan)" stroke="var(--ink)" strokeWidth="3" />
            <circle cx="32" cy="25" r="9" fill="var(--card)" stroke="var(--ink)" strokeWidth="3" />
            <path d="M14 52c2.5-9 9.5-14 18-14s15.5 5 18 14" fill="var(--card)" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <div>
            <h2 className="invite-title">Buildings want to know who’s swiping</h2>
            <p>Make a dating profile. Buildings that are your type or love your answers say yes more often.</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setEditing(true)}>Make your profile</button>
        </div>
        {children}
      </section>
    )
  }
  return (
    <ProfileView profile={profile} share={share} onEdit={() => setEditing(true)} onDelete={onDelete}>
      {children}
    </ProfileView>
  )
}

function ProfileView({ profile, share, onEdit, onDelete, children }: {
  profile: PlayerProfile
  share: typeof shareProfile
  onEdit: () => void
  onDelete: () => void
  children?: ReactNode
}) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null)
  const band = useRef<HTMLDivElement>(null)
  const sound = useSound()
  const onShare = async () => {
    setBusy(true)
    // The code that draws the image loads when someone first shares, not with the game.
    const avatar = band.current?.querySelector('svg') ?? null
    const result = await share(() => profileCard().then((m) => m.makeProfileImage(profile, avatar)))
    setOutcome(result)
    setBusy(false)
    if (result === 'failed') sound.play('error')
    else if (result !== 'cancelled') sound.play('success')
  }
  const tags = lookingForTags(profile.lookingFor, LAND_USE_LABEL)
  return (
    <section className="profile-page" aria-labelledby="profile-name">
      <article className="profile-card">
        <div className="profile-band" style={{ background: AVATAR_BG[profile.avatar] }} ref={band}>
          <Avatar id={profile.avatar} size={112} />
        </div>
        <div className="profile-card-body">
          <p className="profile-eyebrow">Your dating profile</p>
          <h1 id="profile-name" className="building-name">{displayName(profile)}</h1>
          {profile.answers.map((a) => (
            <div className="prompt" key={a.prompt}>
              <p className="prompt-q">{findPrompt(a.prompt)?.question}</p>
              <p className="prompt-a">{findAnswer(a.prompt, a.answer)?.text}</p>
            </div>
          ))}
          <h2 className="sheet-section">Looking for</h2>
          {tags.length ? (
            <ul className="tag-list">{tags.map((t) => <li key={t}>{t}</li>)}</ul>
          ) : (
            <p className="profile-open">Open to anything. Every building has a chance.</p>
          )}
        </div>
      </article>
      <div className="profile-actions">
        <button type="button" className="btn btn-primary" onClick={onEdit}>Edit profile</button>
        <button type="button" className="btn" onClick={onShare} disabled={busy}>{busy ? 'Making image…' : 'Share'}</button>
      </div>
      <p className="share-status" role="status">{outcome ? OUTCOME_MESSAGE[outcome] : ''}</p>
      <button
        type="button"
        className={`reset${confirming ? ' is-confirming' : ''}`}
        onClick={() => (confirming ? onDelete() : setConfirming(true))}
        onBlur={() => setConfirming(false)}
      >
        {confirming ? 'Tap again to delete your profile' : 'Delete profile'}
      </button>
      {children}
    </section>
  )
}

interface Draft {
  name: string
  avatar: AvatarId
  slots: { prompt: string; answer: string }[]
  lookingFor: LookingFor
}

function draftFrom(p: PlayerProfile | null): Draft {
  if (p) return { name: p.name, avatar: p.avatar, slots: p.answers.map((a) => ({ ...a })), lookingFor: p.lookingFor }
  return {
    name: '',
    avatar: AVATARS[0].id,
    slots: PROFILE_PROMPTS.slice(0, PROFILE_PROMPT_COUNT).map((q) => ({ prompt: q.id, answer: '' })),
    lookingFor: NO_PREFERENCES,
  }
}

function ProfileForm({ initial, onSave, onCancel }: {
  initial: PlayerProfile | null
  onSave: (p: PlayerProfile) => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState(() => draftFrom(initial))
  const [error, setError] = useState('')
  const sound = useSound()

  const setSlot = (i: number, slot: Draft['slots'][number]) =>
    setDraft((d) => ({ ...d, slots: d.slots.map((s, n) => (n === i ? slot : s)) }))
  const toggle = <K extends keyof LookingFor>(key: K, value: LookingFor[K][number]) =>
    setDraft((d) => {
      const list = d.lookingFor[key] as string[]
      const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
      return { ...d, lookingFor: { ...d.lookingFor, [key]: next } }
    })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const missing = draft.slots.findIndex((s) => !s.answer)
    if (missing >= 0) {
      setError('Pick an answer for each of your three prompts.')
      sound.play('error')
      document.querySelector<HTMLInputElement>(`input[name="slot-${missing}"]`)?.focus()
      return
    }
    setError('')
    onSave({ version: 1, name: draft.name.trim(), avatar: draft.avatar, answers: draft.slots, lookingFor: draft.lookingFor })
  }

  return (
    <form className="profile-page profile-form" onSubmit={submit} noValidate aria-labelledby="profile-form-title">
      <h1 id="profile-form-title" className="page-title">{initial ? 'Edit your profile' : 'Make your dating profile'}</h1>
      <p className="profile-lede">Buildings read this before deciding whether to approve you back.</p>

      <label className="field">
        <span>Name <span className="field-optional">(optional)</span></span>
        <input
          value={draft.name}
          maxLength={NAME_MAX}
          autoComplete="nickname"
          placeholder="Anonymous admirer"
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </label>

      <fieldset className="form-group">
        <legend className="form-section">Avatar</legend>
        <div className="avatar-grid">
          {AVATARS.map((a) => (
            <label key={a.id} className="avatar-choice">
              <input
                type="radio"
                name="avatar"
                className="choice-input"
                value={a.id}
                checked={draft.avatar === a.id}
                onChange={() => setDraft({ ...draft, avatar: a.id })}
              />
              <Avatar id={a.id} size={52} />
              <span className="visually-hidden">{a.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <h2 className="form-section">Your prompts</h2>
      <p className="form-hint">Buildings love some answers and wince at a few. Their full profiles say which.</p>
      {draft.slots.map((slot, i) => {
        const takenElsewhere = draft.slots.filter((_, n) => n !== i).map((s) => s.prompt)
        const prompt = findPrompt(slot.prompt)!
        return (
          <fieldset className="prompt-slot" key={i}>
            <legend className="visually-hidden">Prompt {i + 1} of {PROFILE_PROMPT_COUNT}</legend>
            <label className="slot-question">
              <span className="visually-hidden">Prompt {i + 1} question</span>
              <select value={slot.prompt} onChange={(e) => setSlot(i, { prompt: e.target.value, answer: '' })}>
                {PROFILE_PROMPTS.filter((q) => !takenElsewhere.includes(q.id)).map((q) => (
                  <option key={q.id} value={q.id}>{q.question}</option>
                ))}
              </select>
            </label>
            <div className="choice-list">
              {prompt.answers.map((a) => (
                <label key={a.id} className="choice">
                  <input
                    type="radio"
                    name={`slot-${i}`}
                    className="choice-input"
                    value={a.id}
                    checked={slot.answer === a.id}
                    onChange={() => setSlot(i, { prompt: slot.prompt, answer: a.id })}
                  />
                  <span>{a.text}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )
      })}

      <h2 className="form-section">Looking for</h2>
      <p className="form-hint">Pick any that apply. Leave a group empty if you don’t mind.</p>
      <ChipGroup legend="Building type" options={LAND_USES} labels={LAND_USE_LABEL} chosen={draft.lookingFor.types} onToggle={(v) => toggle('types', v)} />
      <ChipGroup legend="Height" options={HEIGHTS} labels={HEIGHT_LABEL} chosen={draft.lookingFor.heights} onToggle={(v) => toggle('heights', v)} />
      <ChipGroup legend="Stage" options={STATUSES} labels={STAGE_LABEL} chosen={draft.lookingFor.stages} onToggle={(v) => toggle('stages', v)} />
      <ChipGroup legend="Extras" options={EXTRAS} labels={EXTRA_LABEL} chosen={draft.lookingFor.extras} onToggle={(v) => toggle('extras', v)} />

      <p className="form-error" role="alert">{error}</p>
      <div className="profile-actions">
        <button type="submit" className="btn btn-primary" data-sound="none">Save profile</button>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

function ChipGroup<T extends string>({ legend, options, labels, chosen, onToggle }: {
  legend: string
  options: readonly T[]
  labels: Record<T, string>
  chosen: readonly T[]
  onToggle: (v: T) => void
}) {
  return (
    <fieldset className="form-group">
      <legend className="form-label">{legend}</legend>
      <div className="chip-options">
        {options.map((o) => (
          <label key={o} className="chip chip-check">
            <input type="checkbox" className="choice-input" checked={chosen.includes(o)} onChange={() => onToggle(o)} />
            {labels[o]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
