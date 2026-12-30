export const toast = (message, type = 'ok') => window.dispatchEvent(new CustomEvent('toast', { detail: { message, type } }));

/** Run an action and show its error, or a success message. Returns false when it failed. */
export async function run(action, success) {
  try {
    const result = await action();
    if (success) toast(success);
    return result ?? true;
  } catch (error) {
    toast(error.message, 'bad');
    return false;
  }
}
