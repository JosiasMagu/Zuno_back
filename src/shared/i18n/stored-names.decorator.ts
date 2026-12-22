import { SetMetadata } from '@nestjs/common';

export const STORED_NAMES = 'i18n:stored-names';

/**
 * The answer keeps names as they are stored: an English request still gets
 * the Portuguese `name` next to `nameEn`. For the screens that edit them,
 * where swapping one for the other would put the wrong name in the form.
 */
export const StoredNames = () => SetMetadata(STORED_NAMES, true);
