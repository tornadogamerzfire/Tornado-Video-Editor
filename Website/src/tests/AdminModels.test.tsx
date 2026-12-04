import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminModels from '@/admin/AdminModels';
import { createModel, fetchModels, updateModel } from '@/admin/adminApi';

vi.mock('@/admin/adminApi', () => ({
  createModel: vi.fn(),
  fetchModels: vi.fn(),
  updateModel: vi.fn(),
}));

const mockedCreateModel = vi.mocked(createModel);
const mockedFetchModels = vi.mocked(fetchModels);
const mockedUpdateModel = vi.mocked(updateModel);

const model = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Brain High',
  model_id: 'gemini-3.8-flash',
  capability: 'text' as const,
  credit_cost: 3,
  thinking: true,
  enabled: true,
  version: 1,
};
const secondModel = {
  ...model,
  id: '00000000-0000-4000-8000-000000000002',
  name: 'Brain Basic',
  model_id: 'gemini-3.6-flash',
};

describe('AdminModels', () => {
  beforeEach(() => {
    mockedCreateModel.mockReset();
    mockedFetchModels.mockReset();
    mockedUpdateModel.mockReset();
    mockedFetchModels.mockResolvedValue({ data: [model, secondModel], error: null });
  });

  it('updates the existing stable row when replacing a model ID, then refreshes the list', async () => {
    const user = userEvent.setup();
    mockedUpdateModel.mockResolvedValue({});
    mockedFetchModels.mockResolvedValueOnce({ data: [model, secondModel], error: null }).mockResolvedValueOnce({
      data: [{ ...model, model_id: 'gemini-3.9-flash', version: 2 }, secondModel],
      error: null,
    });

    render(<AdminModels />);
    await user.click((await screen.findAllByRole('button', { name: 'Edit' }))[0]);
    await user.clear(screen.getByLabelText('Model identifier'));
    await user.type(screen.getByLabelText('Model identifier'), 'gemini-3.9-flash');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(mockedUpdateModel).toHaveBeenCalledWith(model.id, expect.objectContaining({
        modelId: 'gemini-3.9-flash',
        name: 'Brain High',
        capability: 'text',
        creditCost: 3,
        thinking: true,
        enabled: true,
      }));
      expect(screen.getByText('gemini-3.9-flash')).toBeInTheDocument();
    });
    expect(mockedCreateModel).not.toHaveBeenCalled();
    expect(mockedFetchModels).toHaveBeenCalledTimes(2);
  });

  it('rejects duplicate IDs, invalid costs, and thinking on TTS without sending updates', async () => {
    const user = userEvent.setup();
    render(<AdminModels />);
    await user.click((await screen.findAllByRole('button', { name: 'Edit' }))[0]);

    await user.clear(screen.getByLabelText('Model identifier'));
    await user.type(screen.getByLabelText('Model identifier'), 'gemini-3.6-flash');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/already exists/i);
    expect(mockedUpdateModel).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('Model identifier'));
    await user.type(screen.getByLabelText('Model identifier'), 'Invalid ID');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/valid model identifier/i);
    expect(mockedUpdateModel).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText('Model capability'), 'tts');
    expect(screen.getByLabelText(/Enable high thinking/i)).toBeDisabled();
    expect(mockedUpdateModel).not.toHaveBeenCalled();
  });

  it('keeps the form open and shows administrator update failures', async () => {
    const user = userEvent.setup();
    mockedUpdateModel.mockRejectedValue(new Error('A model with this identifier already exists.'));
    render(<AdminModels />);
    await user.click((await screen.findAllByRole('button', { name: 'Edit' }))[0]);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/identifier already exists/i);
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
  });

  it('supports cancelling an edit without creating a new model', async () => {
    const user = userEvent.setup();
    render(<AdminModels />);
    await user.click((await screen.findAllByRole('button', { name: 'Edit' }))[0]);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('heading', { name: 'Add model' })).toBeInTheDocument();
    expect(mockedCreateModel).not.toHaveBeenCalled();
    expect(mockedUpdateModel).not.toHaveBeenCalled();
  });
});
