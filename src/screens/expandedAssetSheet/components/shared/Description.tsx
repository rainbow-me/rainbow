import React, { memo, useMemo, useState } from 'react';

import { ButtonPressAnimation } from '@/components/animations/ButtonPressAnimation';
import { Bleed, Box, IconContainer, Text, TextShadow } from '@/design-system';
import * as i18n from '@/languages';
import { logger } from '@/logger';
import { THICK_BORDER_WIDTH } from '@/styles/constants';

import { useExpandedAssetSheetContext } from '../../context/ExpandedAssetSheetContext';
import { Row } from './Row';

function truncate(text: string) {
  try {
    const minTruncatedLength = 100;

    const paragraphs = text.split('\n').filter(paragraph => paragraph.trim().length > 0);
    if (!paragraphs.length) return text;

    const firstParagraph = paragraphs[0];
    const secondParagraph = paragraphs[1];
    const first4Sentences = text.split('.').slice(0, 4).join('.') + '.';

    const firstSection = firstParagraph.length > minTruncatedLength ? firstParagraph : [firstParagraph, secondParagraph].join('\n\n');
    const shorterOne = first4Sentences.length < firstSection.length ? first4Sentences : firstSection;

    // If there is not much to expand, return the whole text
    if (text.length < shorterOne.length * 1.5) {
      return text;
    }

    return shorterOne;
  } catch (error) {
    logger.warn('[Description]: Error truncating text', { error, text });
    return text;
  }
}

export const Description = memo(function Description({ text }: { text: string }) {
  const { accentColors } = useExpandedAssetSheetContext();

  const truncatedText = useMemo(() => truncate(text), [text]);
  const canExpand = text.length > truncatedText.length;
  const [showFullDescription, setShowFullDescription] = useState(!canExpand);

  return (
    <Box gap={16}>
      <Text color="labelTertiary" size="17pt / 150%" weight="medium">
        {showFullDescription ? text : truncatedText}
      </Text>
      {!showFullDescription && (
        <ButtonPressAnimation scaleTo={0.96} onPress={() => setShowFullDescription(prev => !prev)}>
          <Row highlighted={true}>
            <Bleed vertical="4px" horizontal="2px">
              <Box width="full" flexDirection="row" alignItems="center" gap={8}>
                <Box
                  width={{ custom: 20 }}
                  height={{ custom: 20 }}
                  borderRadius={40}
                  style={{ backgroundColor: accentColors.opacity6 }}
                  borderWidth={THICK_BORDER_WIDTH}
                  borderColor={{ custom: accentColors.opacity2 }}
                  alignItems="center"
                  justifyContent="center"
                >
                  <IconContainer height={20} width={20}>
                    <TextShadow blur={12} shadowOpacity={0.24}>
                      <Text
                        align="center"
                        color={{ custom: accentColors.color }}
                        size="icon 10px"
                        style={{ paddingTop: 1.25 }}
                        weight="black"
                      >
                        􀆈
                      </Text>
                    </TextShadow>
                  </IconContainer>
                </Box>
                <TextShadow blur={12} shadowOpacity={0.24}>
                  <Text color={{ custom: accentColors.color }} size="17pt" weight="semibold">
                    {i18n.t(i18n.l.button.more)}
                  </Text>
                </TextShadow>
              </Box>
            </Bleed>
          </Row>
        </ButtonPressAnimation>
      )}
    </Box>
  );
});
