const FILE_INPUT = 'input[data-testid="ai-file"]';
const MOCK_SIZE = { w: 160, h: 100 };

async function mockPicture(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = MOCK_SIZE.w;
  canvas.height = MOCK_SIZE.h;

  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f4efe6';
  ctx.fillRect(0, 0, MOCK_SIZE.w, MOCK_SIZE.h);
  ctx.fillStyle = '#ff5100';
  ctx.beginPath();
  ctx.roundRect(48, 38, 64, 24, 12);
  ctx.fill();

  const blob = await new Promise<Blob>((done) => canvas.toBlob((made) => done(made!), 'image/png'));

  return new File([blob], 'pricing-mock.png', { type: 'image/png' });
}

export async function attachDemoFiles(root: HTMLElement): Promise<void> {
  const input = root.querySelector<HTMLInputElement>(FILE_INPUT);
  if (!input) {
    return;
  }

  const transfer = new DataTransfer();
  transfer.items.add(await mockPicture());
  transfer.items.add(new File(['pricing brief'], 'brief.pdf', { type: 'application/pdf' }));

  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}
