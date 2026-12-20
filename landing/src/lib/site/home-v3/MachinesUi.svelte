<script lang="ts">
  const MACHINES = [
    { name: 'studio-mac', kind: 'desktop', meta: 'macOS · Feega 0.7', online: true, seen: 'now', people: [{ name: 'Andrea', role: 'Owner' }, { name: 'Sara', role: 'Editor' }] },
    { name: 'team-cloud', kind: 'cloud', meta: 'Linux · 4 vCPU', online: true, seen: 'now', people: [{ name: 'Luca', role: 'Editor' }] }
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
          <span class="status" class:live={machine.online}>online</span>
          <span class="seen">last seen {machine.seen}</span>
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
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 16px;
    background: #141414;
    list-style: none;
    color: #fff;
  }

  li {
    display: grid;
    gap: 8px;
    padding: 12px 16px;
  }

  li + li {
    border-top: 1px solid rgba(255, 255, 255, 0.12);
  }

  .top {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .info {
    display: grid;
    flex: 1;
    gap: 2px;
    min-width: 0;
  }

  .name {
    font-size: 16px;
    letter-spacing: -0.02em;
  }

  .kind {
    margin-left: 6px;
    padding: 2px 8px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.1);
    font-size: 12px;
  }

  .meta,
  .seen {
    color: rgba(255, 255, 255, 0.5);
    font-size: 13px;
  }

  .state {
    display: grid;
    justify-items: end;
    gap: 2px;
  }

  .status {
    color: rgba(255, 255, 255, 0.5);
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
  }

  .status.live {
    color: #2f6bff;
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
  }

  .face {
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.14);
    font-size: 10px;
  }

  .role {
    color: rgba(255, 255, 255, 0.5);
  }
</style>
