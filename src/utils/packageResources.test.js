import { packageSoldOnResource } from './packageResources';

const playArea = { id: 'play', name: 'Play Area' };
const hall = { id: 'hall', name: 'Soft play hall' };

describe('packages offered at check-in', () => {
  it('keeps a package linked to this resource and hides one sold on another', () => {
    const pkg = { resource_ids: ['play'] };
    expect(packageSoldOnResource(pkg, 'play', [playArea, hall])).toBe(true);
    expect(packageSoldOnResource(pkg, 'hall', [playArea, hall])).toBe(false);
  });

  it('shows a package whose only resource was deleted', () => {
    expect(packageSoldOnResource({ resource_ids: ['deleted-hall'] }, 'play', [playArea])).toBe(true);
  });
});
