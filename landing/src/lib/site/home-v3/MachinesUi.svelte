<script lang="ts">
  const MACHINES = [
    { name: 'studio-mac', kind: 'E2E relay', meta: 'macOS · local repo · live link', online: true, seen: 'encrypted', people: [{ name: 'Andrea', role: 'Owner' }, { name: 'Sara', role: 'Editor' }] },
    { name: 'team-cloud', kind: 'self-hosted', meta: 'Linux · 4 vCPU · remote collab', online: true, seen: 'realtime', people: [{ name: 'Luca', role: 'Editor' }, { name: 'Elena', role: 'Reviewer' }] }
  ];
</script>

<ul class="machines">
  {#each MACHINES as machine (machine.name)}
    <li>
      <div class="top">
        <div class="info">
          <span class="name">{machine.name} <span class="kind">{machine.kind}</span></span>
          <span class="meta">{machine.meta}</span>
        </div>
        <div class="state">
          <span class="status" class:live={machine.online}><i class="live-dot" aria-hidden="true"></i>online</span>
          <span class="seen">{machine.seen}</span>
        </div>
      </div>

      <div class="people">
        {#each machine.people as person (person.name)}
          <span class="person"><span class="face">{person.name[0]}</span>{person.name}<span class="role">{person.role}</span></span>
        {/each}
      </div>
    </li>
  {/each}
</ul>

<style>
  .machines {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 14px;
    background: #141417;
    list-style: none;
    color: #fff;
  }

  li {
    display: grid;
    gap: 10px;
    padding: 15px 18px;
  }

  li + li {
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }

  .top {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .info {
    display: grid;
    flex: 1;
    gap: 3px;
    min-width: 0;
  }

  .name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
    font-size: 15.5px;
    font-weight: 500;
    letter-spacing: -0.02em;
    white-space: nowrap;
  }

  .kind {
    padding: 2px 8px;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    color: rgba(255, 255, 255, 0.72);
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 10.5px;
    font-weight: 400;
    white-space: nowrap;
  }

  .meta,
  .seen {
    color: rgba(255, 255, 255, 0.48);
    font-size: 12.5px;
  }

  .state {
    display: grid;
    justify-items: end;
    gap: 3px;
  }

  .status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: rgba(255, 255, 255, 0.5);
    font-family: 'Fragment Mono', monospace;
    font-size: 11.5px;
  }

  .status.live {
    color: #5b8dff;
  }

  .live-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
  }

  .people {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
  }

  .person {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: rgba(255, 255, 255, 0.88);
  }

  .face {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.12);
    font-size: 10px;
    font-weight: 600;
  }

  .role {
    color: rgba(255, 255, 255, 0.46);
  }
</style>
