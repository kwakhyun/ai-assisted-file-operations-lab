interface AppHeaderProps {
  errorSimulation: boolean;
  disabled: boolean;
  onErrorSimulationChange: (enabled: boolean) => void;
}

export function AppHeader({
  errorSimulation,
  disabled,
  onErrorSimulationChange
}: AppHeaderProps) {
  return (
    <header className="header">
      <div>
        <p className="eyebrow">Recovery Engine</p>
        <h1>재개 가능한 청크 업로드</h1>
      </div>
      <label className="toggle">
        <input
          type="checkbox"
          checked={errorSimulation}
          disabled={disabled}
          onChange={(event) => onErrorSimulationChange(event.target.checked)}
        />
        오류 시뮬레이션
      </label>
    </header>
  );
}
