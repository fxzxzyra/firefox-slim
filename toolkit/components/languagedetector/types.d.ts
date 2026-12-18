/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export interface DetectionOptions {
  text: string;
  isHTML?: boolean;
  tld?: string;
  encoding?: string;
  language?: string;
}

export interface MultilingualSection {
  languageCode: string;
  percent: number;
}

export interface DetectionResult {
  language: string;
  confident: boolean;
  languages: MultilingualSection[];
}
