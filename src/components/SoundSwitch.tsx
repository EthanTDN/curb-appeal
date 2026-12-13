import { useSoundSetting } from '../sound/SoundContext'

/** Turns the game's sound effects on or off. The choice is remembered on the device. */
export function SoundSwitch() {
  const [on, setOn] = useSoundSetting()
  return (
    <div className="setting-row">
      <span id="sound-setting">
        Sound effects
        <small>Stamps, taps and a little fanfare for a match.</small>
      </span>
      <button type="button" role="switch" className="switch" aria-checked={on} aria-labelledby="sound-setting" data-sound="none" onClick={() => setOn(!on)}>
        <span className="switch-knob" aria-hidden="true" />
        <span className="switch-word" aria-hidden="true">{on ? 'On' : 'Off'}</span>
      </button>
    </div>
  )
}
