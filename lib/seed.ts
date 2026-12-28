import { computeQuestionHash, extractPlainText } from './sanitize';
import type {
  AttemptResponse,
  DatabaseBackup,
  OptionKey,
  Question,
  Subtopic,
  TestAttempt,
  Topic,
} from './types';

function makeQ(
  id: string,
  topicId: string,
  subtopicId: string,
  questionHtml: string,
  options: Record<OptionKey, string>,
  correctAnswer: OptionKey,
  solutionHtml: string,
  createdAt: number
): Question {
  const plain = extractPlainText(questionHtml);
  return {
    id,
    topicId,
    subtopicId,
    type: 'text',
    questionText: questionHtml,
    questionPlainText: plain,
    questionImageId: null,
    options,
    correctAnswer,
    solutionText: solutionHtml,
    solutionImageId: null,
    normalizedHash: computeQuestionHash(plain, options),
    createdAt,
    updatedAt: createdAt,
  };
}

export function buildInitialSeedData(): DatabaseBackup {
  const day = 86_400_000;
  const now = Date.now();

  const topics: Topic[] = [
    {
      id: 'topic_polity',
      name: 'Indian Polity',
      description: 'Constitutional framework, rights, duties, union executive, legislature, and judiciary.',
      createdAt: now - 18 * day,
      updatedAt: now - 2 * day,
    },
    {
      id: 'topic_history',
      name: 'History',
      description: 'Ancient civilizations, medieval dynasties, modern reforms, and the freedom struggle.',
      createdAt: now - 16 * day,
      updatedAt: now - 3 * day,
    },
    {
      id: 'topic_quant',
      name: 'Quantitative Aptitude',
      description: 'Core arithmetic foundations including percentages, profit & loss, ratios, and work rates.',
      createdAt: now - 12 * day,
      updatedAt: now - 1 * day,
    },
    {
      id: 'topic_science',
      name: 'General Science',
      description: 'Essential concepts in physics, chemistry, and human biology frequently tested in exams.',
      createdAt: now - 10 * day,
      updatedAt: now - 4 * day,
    },
  ];

  const subtopics: Subtopic[] = [
    // Polity
    { id: 'sub_constitution', topicId: 'topic_polity', name: 'Constitution', createdAt: now - 18 * day, updatedAt: now - 18 * day },
    { id: 'sub_fund_rights', topicId: 'topic_polity', name: 'Fundamental Rights', createdAt: now - 17 * day, updatedAt: now - 17 * day },
    { id: 'sub_fund_duties', topicId: 'topic_polity', name: 'Fundamental Duties', createdAt: now - 17 * day, updatedAt: now - 17 * day },
    { id: 'sub_parliament', topicId: 'topic_polity', name: 'Parliament', createdAt: now - 16 * day, updatedAt: now - 16 * day },
    { id: 'sub_president', topicId: 'topic_polity', name: 'President', createdAt: now - 15 * day, updatedAt: now - 15 * day },
    { id: 'sub_supreme_court', topicId: 'topic_polity', name: 'Supreme Court', createdAt: now - 15 * day, updatedAt: now - 15 * day },
    // History
    { id: 'sub_ancient', topicId: 'topic_history', name: 'Ancient History', createdAt: now - 16 * day, updatedAt: now - 16 * day },
    { id: 'sub_medieval', topicId: 'topic_history', name: 'Medieval History', createdAt: now - 15 * day, updatedAt: now - 15 * day },
    { id: 'sub_modern', topicId: 'topic_history', name: 'Modern History', createdAt: now - 14 * day, updatedAt: now - 14 * day },
    { id: 'sub_movement', topicId: 'topic_history', name: 'Indian National Movement', createdAt: now - 13 * day, updatedAt: now - 13 * day },
    // Quant
    { id: 'sub_percentages', topicId: 'topic_quant', name: 'Percentages', createdAt: now - 12 * day, updatedAt: now - 12 * day },
    { id: 'sub_profit_loss', topicId: 'topic_quant', name: 'Profit & Loss', createdAt: now - 11 * day, updatedAt: now - 11 * day },
    { id: 'sub_ratio', topicId: 'topic_quant', name: 'Ratio & Proportion', createdAt: now - 10 * day, updatedAt: now - 10 * day },
    // Science
    { id: 'sub_physics', topicId: 'topic_science', name: 'Physics', createdAt: now - 10 * day, updatedAt: now - 10 * day },
    { id: 'sub_chemistry', topicId: 'topic_science', name: 'Chemistry', createdAt: now - 9 * day, updatedAt: now - 9 * day },
    { id: 'sub_biology', topicId: 'topic_science', name: 'Biology', createdAt: now - 8 * day, updatedAt: now - 8 * day },
  ];

  const questions: Question[] = [
    // --- Indian Polity (12 questions) ---
    makeQ(
      'q_pol_1',
      'topic_polity',
      'sub_constitution',
      '<p>Which Constitutional Amendment Act added the words <strong>Socialist</strong>, <strong>Secular</strong>, and <strong>Integrity</strong> to the Preamble of the Indian Constitution?</p>',
      {
        A: '40th Constitutional Amendment Act, 1976',
        B: '42nd Constitutional Amendment Act, 1976',
        C: '44th Constitutional Amendment Act, 1978',
        D: '86th Constitutional Amendment Act, 2002',
      },
      'B',
      '<p>The <strong>42nd Constitutional Amendment Act, 1976</strong> (often called the "Mini Constitution") amended the Preamble once to add three new words: <em>Socialist</em>, <em>Secular</em>, and <em>Integrity</em>.</p><p>The 44th Amendment (1978) removed the Right to Property from Fundamental Rights and made it a legal right under Article 300A.</p>',
      now - 17 * day
    ),
    makeQ(
      'q_pol_2',
      'topic_polity',
      'sub_constitution',
      '<p>The concept of <strong>Single Citizenship</strong> in the Indian Constitution has been borrowed from which country?</p>',
      {
        A: 'United States of America',
        B: 'Canada',
        C: 'United Kingdom (Britain)',
        D: 'Australia',
      },
      'C',
      '<p>India adopted <strong>Single Citizenship</strong> from the <strong>British Constitution</strong> to promote fraternity and unity across the country, unlike the dual citizenship system followed in the USA and Switzerland.</p>',
      now - 16 * day
    ),
    makeQ(
      'q_pol_3',
      'topic_polity',
      'sub_fund_rights',
      '<p>Which Article of the Indian Constitution is described by Dr. B.R. Ambedkar as the <strong>"Heart and Soul of the Constitution"</strong>?</p>',
      {
        A: 'Article 14',
        B: 'Article 19',
        C: 'Article 21',
        D: 'Article 32',
      },
      'D',
      '<p><strong>Article 32</strong> guarantees the <em>Right to Constitutional Remedies</em>, empowering citizens to directly approach the Supreme Court to enforce Fundamental Rights through five writs: Habeas Corpus, Mandamus, Prohibition, Quo Warranto, and Certiorari.</p>',
      now - 15 * day
    ),
    makeQ(
      'q_pol_4',
      'topic_polity',
      'sub_fund_rights',
      '<p>Which writ is issued by a higher court to a lower court or tribunal to prevent it from <strong>exceeding its jurisdiction</strong>?</p>',
      {
        A: 'Mandamus',
        B: 'Prohibition',
        C: 'Quo Warranto',
        D: 'Habeas Corpus',
      },
      'B',
      '<p><strong>Prohibition</strong> literally means "to forbid." It is issued by a higher court to a lower court or tribunal to stop proceedings when the lower court exceeds its jurisdiction. <em>Certiorari</em> is curative (issued after an order), whereas <em>Prohibition</em> is preventive.</p>',
      now - 14 * day
    ),
    makeQ(
      'q_pol_5',
      'topic_polity',
      'sub_fund_duties',
      '<p>Fundamental Duties were incorporated into Part IV-A of the Indian Constitution on the recommendation of which committee?</p>',
      {
        A: 'Sarkaria Commission',
        B: 'Swaran Singh Committee',
        C: 'Balwant Rai Mehta Committee',
        D: 'Punchhi Commission',
      },
      'B',
      '<p>Based on the <strong>Swaran Singh Committee</strong> recommendations, 10 Fundamental Duties were inserted into Article 51A (Part IV-A) by the 42nd Amendment Act, 1976. The 11th duty (education for children aged 6–14) was added by the 86th Amendment Act, 2002.</p>',
      now - 13 * day
    ),
    makeQ(
      'q_pol_6',
      'topic_polity',
      'sub_fund_duties',
      '<p>How many Fundamental Duties are currently listed under <strong>Article 51A</strong> of the Indian Constitution?</p>',
      {
        A: '9',
        B: '10',
        C: '11',
        D: '12',
      },
      'C',
      '<p>Originally 10 duties were added in 1976. One more duty — Article 51A(k), directing parents/guardians to provide educational opportunities to children aged 6 to 14 years — was added in 2002, bringing the total to <strong>11</strong>.</p>',
      now - 12 * day
    ),
    makeQ(
      'q_pol_7',
      'topic_polity',
      'sub_parliament',
      '<p>Who presides over a <strong>joint sitting</strong> of the two Houses of Parliament called under Article 108?</p>',
      {
        A: 'President of India',
        B: 'Chairman of Rajya Sabha',
        C: 'Speaker of Lok Sabha',
        D: 'Prime Minister',
      },
      'C',
      '<p>Under Article 118(4), the <strong>Speaker of the Lok Sabha</strong> presides over a joint sitting of Parliament. In the Speaker’s absence, the Deputy Speaker of Lok Sabha presides, followed by the Deputy Chairman of Rajya Sabha.</p><p>Note: A joint sitting is <em>summoned</em> by the President, not presided over by them.</p>',
      now - 11 * day
    ),
    makeQ(
      'q_pol_8',
      'topic_polity',
      'sub_parliament',
      '<p>The final authority to decide whether a bill is a <strong>Money Bill</strong> or not rests with:</p>',
      {
        A: 'The Finance Minister',
        B: 'The President of India',
        C: 'The Speaker of the Lok Sabha',
        D: 'The Supreme Court',
      },
      'C',
      '<p>Under <strong>Article 110(3)</strong>, if any question arises whether a Bill is a Money Bill or not, the decision of the <strong>Speaker of the Lok Sabha</strong> is final. A Money Bill can only be introduced in the Lok Sabha on the prior recommendation of the President.</p>',
      now - 10 * day
    ),
    makeQ(
      'q_pol_9',
      'topic_polity',
      'sub_president',
      '<p>Which Article empowers the President of India to promulgate <strong>Ordinances</strong> when Parliament is not in session?</p>',
      {
        A: 'Article 112',
        B: 'Article 123',
        C: 'Article 143',
        D: 'Article 213',
      },
      'B',
      '<p><strong>Article 123</strong> grants the President ordinance-making power during the recess of Parliament. For state Governors, the corresponding provision is <strong>Article 213</strong>. Every ordinance must be approved by Parliament within 6 weeks of reassembly.</p>',
      now - 9 * day
    ),
    makeQ(
      'q_pol_10',
      'topic_polity',
      'sub_president',
      '<p>Who administers the oath of office to the <strong>President of India</strong>?</p>',
      {
        A: 'Vice President of India',
        B: 'Speaker of Lok Sabha',
        C: 'Chief Justice of India',
        D: 'Attorney General of India',
      },
      'C',
      '<p>Under <strong>Article 60</strong>, the President takes the oath of office in the presence of the <strong>Chief Justice of India</strong>, and in the CJI’s absence, the senior-most Judge of the Supreme Court.</p>',
      now - 8 * day
    ),
    makeQ(
      'q_pol_11',
      'topic_polity',
      'sub_supreme_court',
      '<p>In which landmark judgment did the Supreme Court propound the <strong>Basic Structure Doctrine</strong>?</p>',
      {
        A: 'Golaknath vs State of Punjab (1967)',
        B: 'Kesavananda Bharati vs State of Kerala (1973)',
        C: 'Minerva Mills vs Union of India (1980)',
        D: 'Maneka Gandhi vs Union of India (1978)',
      },
      'B',
      '<p>In <strong>Kesavananda Bharati vs State of Kerala (1973)</strong>, a historic 13-judge Constitution Bench ruled (7–6) that Parliament can amend any part of the Constitution under Article 368 <em>as long as it does not alter its Basic Structure</em>.</p>',
      now - 7 * day
    ),
    makeQ(
      'q_pol_12',
      'topic_polity',
      'sub_supreme_court',
      '<p>Under which Article does the Supreme Court exercise its <strong>Advisory Jurisdiction</strong> to give opinions to the President?</p>',
      {
        A: 'Article 131',
        B: 'Article 136',
        C: 'Article 143',
        D: 'Article 148',
      },
      'C',
      '<p><strong>Article 143</strong> authorizes the President to seek the opinion of the Supreme Court on matters of public importance or pre-Constitution treaties. <ul><li>Article 131: Original Jurisdiction</li><li>Article 136: Special Leave Petition</li><li>Article 148: Comptroller and Auditor General (CAG)</li></ul></p>',
      now - 6 * day
    ),

    // --- History (8 questions) ---
    makeQ(
      'q_his_1',
      'topic_history',
      'sub_ancient',
      '<p>Which Indus Valley Civilization site is famous for its well-engineered <strong>artificial dockyard</strong>?</p>',
      {
        A: 'Mohenjo-daro',
        B: 'Harappa',
        C: 'Lothal',
        D: 'Kalibangan',
      },
      'C',
      '<p><strong>Lothal</strong>, located in modern-day Gujarat along the Bhogava river, is renowned for the world’s earliest known tidal dockyard connecting the city to ancient trade routes across the Arabian Sea.</p>',
      now - 14 * day
    ),
    makeQ(
      'q_his_2',
      'topic_history',
      'sub_ancient',
      '<p>The <strong>Third Buddhist Council</strong> was convened at Pataliputra under the patronage of which ruler?</p>',
      {
        A: 'Ajatashatru',
        B: 'Kalasoka',
        C: 'Ashoka',
        D: 'Kanishka',
      },
      'C',
      '<p>Emperor <strong>Ashoka</strong> convened the Third Buddhist Council around 250 BCE at Pataliputra, presided over by Moggaliputta Tissa. The council compiled the <em>Abhidhamma Pitaka</em> and dispatched missionaries to distant lands.</p>',
      now - 13 * day
    ),
    makeQ(
      'q_his_3',
      'topic_history',
      'sub_medieval',
      '<p>Who introduced the <strong>Market Control Policy</strong> and price regulation system during the Delhi Sultanate?</p>',
      {
        A: 'Iltutmish',
        B: 'Alauddin Khalji',
        C: 'Muhammad bin Tughlaq',
        D: 'Firoz Shah Tughlaq',
      },
      'B',
      '<p><strong>Alauddin Khalji</strong> implemented strict market reforms with separate markets for grains, cloth, horses, and cattle to maintain a large standing army at fixed, affordable salaries.</p>',
      now - 12 * day
    ),
    makeQ(
      'q_his_4',
      'topic_history',
      'sub_medieval',
      '<p>The <strong>Battle of Talikota (1565)</strong> led to the decline of which powerful South Indian empire?</p>',
      {
        A: 'Chola Empire',
        B: 'Vijayanagara Empire',
        C: 'Rashtrakuta Dynasty',
        D: 'Satavahana Dynasty',
      },
      'B',
      '<p>In the Battle of Talikota (January 1565), a coalition of Deccan Sultanates defeated the <strong>Vijayanagara Empire</strong>, resulting in the sacking of its magnificent capital, Hampi.</p>',
      now - 11 * day
    ),
    makeQ(
      'q_his_5',
      'topic_history',
      'sub_modern',
      '<p>Who founded the <strong>Brahmo Samaj</strong> in Calcutta in 1828 to reform Hindu society?</p>',
      {
        A: 'Swami Dayananda Saraswati',
        B: 'Raja Ram Mohan Roy',
        C: 'Ishwar Chandra Vidyasagar',
        D: 'Swami Vivekananda',
      },
      'B',
      '<p><strong>Raja Ram Mohan Roy</strong> established the Brahmo Samaj in 1828, advocating monotheism and campaigning vigorously against social evils such as Sati, child marriage, and caste discrimination.</p>',
      now - 10 * day
    ),
    makeQ(
      'q_his_6',
      'topic_history',
      'sub_modern',
      '<p>The <strong>Permanent Settlement of Bengal (1793)</strong> was introduced by which Governor-General?</p>',
      {
        A: 'Lord Warren Hastings',
        B: 'Lord Cornwallis',
        C: 'Lord Wellesley',
        D: 'Lord Dalhousie',
      },
      'B',
      '<p><strong>Lord Cornwallis</strong> introduced the Permanent Settlement (Zamindari System) in 1793 across Bengal, Bihar, and Orissa, fixing land revenue permanently in agreement with Zamindars.</p>',
      now - 9 * day
    ),
    makeQ(
      'q_his_7',
      'topic_history',
      'sub_movement',
      '<p>At which session of the Indian National Congress was the historic resolution for <strong>Purna Swaraj (Complete Independence)</strong> passed?</p>',
      {
        A: 'Calcutta Session, 1928',
        B: 'Lahore Session, 1929',
        C: 'Karachi Session, 1931',
        D: 'Surat Session, 1907',
      },
      'B',
      '<p>During the <strong>Lahore Session (December 1929)</strong>, presided over by Jawaharlal Nehru, the Congress declared <strong>Purna Swaraj</strong> as its ultimate goal and resolved to celebrate 26 January 1930 as Independence Day.</p>',
      now - 8 * day
    ),
    makeQ(
      'q_his_8',
      'topic_history',
      'sub_movement',
      '<p>The <strong>Quit India Movement</strong> was launched on 8 August 1942 from which ground in Mumbai?</p>',
      {
        A: 'Azad Maidan',
        B: 'Shivaji Park',
        C: 'Gowalia Tank Maidan',
        D: 'Cross Maidan',
      },
      'C',
      '<p>Mahatma Gandhi gave the iconic call <em>"Do or Die"</em> at <strong>Gowalia Tank Maidan</strong> (now August Kranti Maidan) in Bombay on 8 August 1942, inaugurating the Quit India Movement.</p>',
      now - 7 * day
    ),

    // --- Quantitative Aptitude (6 questions) ---
    makeQ(
      'q_qnt_1',
      'topic_quant',
      'sub_percentages',
      '<p>If the price of a commodity increases by <strong>25%</strong>, by what percentage must a household reduce its consumption so that total expenditure remains unchanged?</p>',
      {
        A: '15%',
        B: '20%',
        C: '22.5%',
        D: '25%',
      },
      'B',
      '<p>Use the formula: <code>Reduction % = (R / (100 + R)) × 100</code></p><p>Here, <code>R = 25</code>. Therefore, <code>(25 / 125) × 100 = 20%</code>.</p>',
      now - 10 * day
    ),
    makeQ(
      'q_qnt_2',
      'topic_quant',
      'sub_percentages',
      '<p>A student scored <strong>180 marks</strong> and failed by 20 marks. If the minimum passing mark is <strong>40%</strong>, what is the maximum possible score?</p>',
      {
        A: '450',
        B: '500',
        C: '550',
        D: '600',
      },
      'B',
      '<p>Passing marks = <code>180 + 20 = 200</code>.</p><p>Since <code>40% of Max Marks = 200</code>, Max Marks = <code>200 / 0.40 = 500</code>.</p>',
      now - 9 * day
    ),
    makeQ(
      'q_qnt_3',
      'topic_quant',
      'sub_profit_loss',
      '<p>A shopkeeper sells an article for <strong>$720</strong> at a profit of <strong>20%</strong>. What was the cost price of the article?</p>',
      {
        A: '$560',
        B: '$580',
        C: '$600',
        D: '$640',
      },
      'C',
      '<p><code>SP = CP × (1 + Profit%/100)</code></p><p>So, <code>720 = CP × 1.20</code> ⇒ <code>CP = 720 / 1.20 = $600</code>.</p>',
      now - 8 * day
    ),
    makeQ(
      'q_qnt_4',
      'topic_quant',
      'sub_profit_loss',
      '<p>Successive discounts of <strong>20%</strong> and <strong>10%</strong> are equivalent to a single discount of:</p>',
      {
        A: '26%',
        B: '28%',
        C: '30%',
        D: '32%',
      },
      'B',
      '<p>Effective discount formula: <code>a + b - (ab / 100)</code></p><p><code>20 + 10 - (20 × 10)/100 = 30 - 2 = 28%</code>.</p>',
      now - 7 * day
    ),
    makeQ(
      'q_qnt_5',
      'topic_quant',
      'sub_ratio',
      '<p>If <code>A : B = 3 : 4</code> and <code>B : C = 5 : 6</code>, what is the ratio <code>A : B : C</code>?</p>',
      {
        A: '15 : 20 : 24',
        B: '12 : 16 : 20',
        C: '15 : 18 : 24',
        D: '10 : 15 : 18',
      },
      'A',
      '<p>Make the common term <code>B</code> equal by taking <code>LCM(4, 5) = 20</code>:</p><ul><li><code>A : B = 15 : 20</code> (multiplied by 5)</li><li><code>B : C = 20 : 24</code> (multiplied by 4)</li></ul><p>Hence, <strong>A : B : C = 15 : 20 : 24</strong>.</p>',
      now - 6 * day
    ),
    makeQ(
      'q_qnt_6',
      'topic_quant',
      'sub_ratio',
      '<p>A sum of <strong>$1,200</strong> is divided among P, Q, and R in the ratio <code>2 : 3 : 5</code>. What is R’s share?</p>',
      {
        A: '$480',
        B: '$520',
        C: '$600',
        D: '$640',
      },
      'C',
      '<p>Total ratio parts = <code>2 + 3 + 5 = 10</code>.</p><p>R’s share = <code>(5 / 10) × 1200 = $600</code>.</p>',
      now - 5 * day
    ),

    // --- General Science (6 questions) ---
    makeQ(
      'q_sci_1',
      'topic_science',
      'sub_physics',
      '<p>What is the SI unit of <strong>Electrical Resistance</strong>?</p>',
      {
        A: 'Ampere',
        B: 'Volt',
        C: 'Ohm',
        D: 'Watt',
      },
      'C',
      '<p>The SI unit of electrical resistance is the <strong>Ohm (Ω)</strong>, defined by Ohm’s Law as <code>R = V / I</code> (1 Volt per 1 Ampere).</p>',
      now - 8 * day
    ),
    makeQ(
      'q_sci_2',
      'topic_science',
      'sub_physics',
      '<p>Which optical phenomenon explains why <strong>stars appear to twinkle</strong> in the night sky?</p>',
      {
        A: 'Total Internal Reflection',
        B: 'Atmospheric Refraction',
        C: 'Dispersion of Light',
        D: 'Scattering of Light',
      },
      'B',
      '<p>Starlight undergoes continuous <strong>atmospheric refraction</strong> as it passes through layers of Earth’s atmosphere with varying temperatures and densities, causing the apparent position and brightness of the star to fluctuate.</p>',
      now - 7 * day
    ),
    makeQ(
      'q_sci_3',
      'topic_science',
      'sub_chemistry',
      '<p>What is the chemical name of <strong>Baking Soda</strong>?</p>',
      {
        A: 'Sodium Carbonate',
        B: 'Sodium Bicarbonate',
        C: 'Calcium Oxychloride',
        D: 'Sodium Hydroxide',
      },
      'B',
      '<p>Baking soda is <strong>Sodium Bicarbonate (NaHCO₃)</strong>. In contrast, <em>Washing soda</em> is Sodium Carbonate (Na₂CO₃·10H₂O), and <em>Bleaching powder</em> is Calcium Oxychloride (CaOCl₂).</p>',
      now - 6 * day
    ),
    makeQ(
      'q_sci_4',
      'topic_science',
      'sub_chemistry',
      '<p>Which gas is commonly known as <strong>Laughing Gas</strong>?</p>',
      {
        A: 'Nitric Oxide (NO)',
        B: 'Nitrous Oxide (N₂O)',
        C: 'Nitrogen Dioxide (NO₂)',
        D: 'Ammonia (NH₃)',
      },
      'B',
      '<p><strong>Nitrous Oxide (N₂O)</strong> produces mild euphoria and analgesic effects when inhaled, earning it the name <em>Laughing Gas</em>. It is widely used in dentistry and minor surgical procedures.</p>',
      now - 5 * day
    ),
    makeQ(
      'q_sci_5',
      'topic_science',
      'sub_biology',
      '<p>Which organelle is known as the <strong>"Powerhouse of the Cell"</strong> because it generates most of the cell’s ATP?</p>',
      {
        A: 'Golgi Apparatus',
        B: 'Ribosome',
        C: 'Mitochondria',
        D: 'Lysosome',
      },
      'C',
      '<p><strong>Mitochondria</strong> carry out aerobic cellular respiration, converting glucose and oxygen into <strong>ATP</strong> (adenosine triphosphate), the primary energy currency of living cells.</p>',
      now - 4 * day
    ),
    makeQ(
      'q_sci_6',
      'topic_science',
      'sub_biology',
      '<p>Deficiency of which vitamin causes <strong>Scurvy</strong>?</p>',
      {
        A: 'Vitamin A',
        B: 'Vitamin B1',
        C: 'Vitamin C',
        D: 'Vitamin D',
      },
      'C',
      '<p><strong>Vitamin C (Ascorbic Acid)</strong> is essential for collagen synthesis. Its deficiency leads to <strong>Scurvy</strong>, characterized by bleeding gums, fatigue, and slow wound healing.</p>',
      now - 3 * day
    ),
  ];

  // Build 4 realistic past attempts with full response snapshots for instant analytics & history
  const attempts: TestAttempt[] = [];
  const attemptResponses: AttemptResponse[] = [];

  const qById = new Map(questions.map((q) => [q.id, q]));
  const subName = new Map(subtopics.map((s) => [s.id, s.name]));

  const buildAttempt = (
    id: string,
    topicId: string,
    topicName: string,
    subtopicId: string | null,
    subtopicName: string | null,
    daysAgo: number,
    timeTakenSeconds: number,
    durationAllocatedSeconds: number,
    picks: Array<{ qId: string; selected: OptionKey | null; marked?: boolean }>
  ) => {
    const completedAt = now - daysAgo * day;
    const startedAt = completedAt - timeTakenSeconds * 1000;
    let correctCount = 0;
    let wrongCount = 0;
    let unattemptedCount = 0;
    const subtopicBreakdown: TestAttempt['subtopicBreakdown'] = {};

    picks.forEach((p, idx) => {
      const q = qById.get(p.qId);
      if (!q) return;
      const status =
        p.selected === null
          ? 'unattempted'
          : p.selected === q.correctAnswer
            ? 'correct'
            : 'wrong';
      if (status === 'correct') correctCount++;
      else if (status === 'wrong') wrongCount++;
      else unattemptedCount++;

      const sName = subName.get(q.subtopicId) || 'General';
      if (!subtopicBreakdown[q.subtopicId]) {
        subtopicBreakdown[q.subtopicId] = {
          subtopicId: q.subtopicId,
          subtopicName: sName,
          total: 0,
          attempted: 0,
          correct: 0,
          wrong: 0,
          unattempted: 0,
        };
      }
      const b = subtopicBreakdown[q.subtopicId];
      b.total++;
      if (status !== 'unattempted') b.attempted++;
      if (status === 'correct') b.correct++;
      else if (status === 'wrong') b.wrong++;
      else b.unattempted++;

      attemptResponses.push({
        id: `${id}_r_${idx}`,
        attemptId: id,
        questionId: q.id,
        questionOrder: idx,
        topicId: q.topicId,
        subtopicId: q.subtopicId,
        subtopicName: sName,
        type: q.type,
        questionText: q.questionText,
        questionImageId: q.questionImageId ?? null,
        options: { ...q.options },
        optionOrder: ['A', 'B', 'C', 'D'],
        selectedAnswer: p.selected,
        correctAnswer: q.correctAnswer,
        status,
        markedForReview: Boolean(p.marked),
        solutionText: q.solutionText,
        solutionImageId: q.solutionImageId ?? null,
      });
    });

    const totalQuestions = picks.length;
    const attemptedCount = correctCount + wrongCount;
    const accuracyPercentage = attemptedCount > 0 ? (correctCount / attemptedCount) * 100 : 0;
    const scorePercentage = totalQuestions > 0 ? (correctCount / totalQuestions) * 100 : 0;

    attempts.push({
      id,
      topicId,
      topicName,
      subtopicId,
      subtopicName,
      startedAt,
      completedAt,
      durationAllocatedSeconds,
      timeTakenSeconds,
      totalQuestions,
      attemptedCount,
      correctCount,
      wrongCount,
      unattemptedCount,
      marksObtained: correctCount,
      maxMarks: totalQuestions,
      accuracyPercentage,
      scorePercentage,
      shuffledQuestions: false,
      shuffledOptions: false,
      timedOut: false,
      subtopicBreakdown,
    });
  };

  buildAttempt('att_seed_1', 'topic_polity', 'Indian Polity', null, null, 7, 342, 600, [
    { qId: 'q_pol_1', selected: 'B' },
    { qId: 'q_pol_2', selected: 'A' }, // wrong
    { qId: 'q_pol_3', selected: 'D' },
    { qId: 'q_pol_4', selected: 'C' }, // wrong
    { qId: 'q_pol_5', selected: 'B' },
    { qId: 'q_pol_6', selected: 'B' }, // wrong
    { qId: 'q_pol_7', selected: 'C' },
    { qId: 'q_pol_8', selected: null, marked: true },
  ]);

  buildAttempt('att_seed_2', 'topic_history', 'History', null, null, 5, 295, 480, [
    { qId: 'q_his_1', selected: 'C' },
    { qId: 'q_his_2', selected: 'D' }, // wrong
    { qId: 'q_his_3', selected: 'B' },
    { qId: 'q_his_4', selected: 'B' },
    { qId: 'q_his_5', selected: 'B' },
    { qId: 'q_his_6', selected: 'A' }, // wrong
    { qId: 'q_his_7', selected: 'B' },
    { qId: 'q_his_8', selected: 'C' },
  ]);

  buildAttempt('att_seed_3', 'topic_quant', 'Quantitative Aptitude', null, null, 3, 410, 600, [
    { qId: 'q_qnt_1', selected: 'B' },
    { qId: 'q_qnt_2', selected: 'B' },
    { qId: 'q_qnt_3', selected: 'C' },
    { qId: 'q_qnt_4', selected: 'C' }, // wrong
    { qId: 'q_qnt_5', selected: 'A' },
    { qId: 'q_qnt_6', selected: 'C' },
  ]);

  buildAttempt('att_seed_4', 'topic_polity', 'Indian Polity', null, null, 1, 288, 600, [
    { qId: 'q_pol_1', selected: 'B' },
    { qId: 'q_pol_2', selected: 'C' },
    { qId: 'q_pol_3', selected: 'D' },
    { qId: 'q_pol_5', selected: 'B' },
    { qId: 'q_pol_7', selected: 'C' },
    { qId: 'q_pol_9', selected: 'B' },
    { qId: 'q_pol_11', selected: 'B' },
    { qId: 'q_pol_12', selected: 'A' }, // wrong
  ]);

  return {
    version: 1,
    exportedAt: now,
    topics,
    subtopics,
    questions,
    images: [],
    attempts,
    attemptResponses,
  };
}
