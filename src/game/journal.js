// "The Lantern's Diary": one page per cleared level. Read in order it answers the story's
// question: who broke the Lantern, and where did Liskra come from.
// [title ru, text ru, title en, text en]
export const PAGES = [
  // Island of mushrooms: the first odd traces.
  ['Осколок в траве', 'Фоня говорит: искры рождаются из света. Но почему ты проснулась под старым дубом одна, свернувшись так, будто тебя кто-то укрыл?',
    'A shard in the grass', 'Fonya says sparks are born from light. So why did you wake alone under the old oak, curled up as if someone had tucked you in?'],
  ['Следы', 'У разбитого Фонаря остались отпечатки лап. Лисьих. Они старше тебя.',
    'Paw prints', 'There are paw prints beside the broken Lantern. A fox’s. They are older than you.'],
  ['Колыбельная', 'Грибной народ напевает песенку про Зарю, что светит во все стороны сразу. Ты знаешь мотив. Откуда?',
    'Lullaby', 'The mushroom folk hum about Zarya, who shines every way at once. You know the tune. How?'],
  ['Царапины', 'Стекло Фонаря исцарапано изнутри. Кто-то очень хотел, чтобы его услышали.',
    'Scratches', 'The Lantern’s glass is scratched from the inside. Someone very much wanted to be heard.'],
  ['Крапинки', 'Царь Мухомор признался: в ночь, когда всё погасло, он слышал два голоса. Один звал. Другой повторял: «Прости».',
    'Spots', 'King Toadstool admits: the night it all went dark, he heard two voices. One was calling. The other kept saying “forgive me”.'],
  // Frozen island: someone was here before.
  ['Тёплый след', 'Дед Ворчун долго смотрел на тебя. «Рыжая. Грела мне лапы. Ты на неё похожа, малышка».',
    'Warm trace', 'Old Grumble looked at you for a long time. “Red fur. She warmed my paws. You look like her, little one.”'],
  ['Имя', 'Подо льдом вмёрзшая ленточка. На ней вышито: «Заре — от лучшей подруги».',
    'A name', 'A ribbon frozen in the ice. Stitched on it: “To Zarya, from her best friend”.'],
  ['Лучшая подруга', 'Фоня увидел ленточку, уронил очки и сказал, что пора идти. Совы не роняют очки просто так.',
    'Best friend', 'Fonya saw the ribbon, dropped his glasses and said it was time to go. Owls do not drop their glasses for nothing.'],
  ['Рисунок на льду', 'Детский рисунок: лиса и её тень держатся за лапы. Над ними сова с большой заслонкой.',
    'A drawing on ice', 'A childlike drawing: a fox and her shadow holding paws. Above them, an owl with a large shutter.'],
  ['Заслонка', '«Тень пугала островитян, — пробормотал во сне Ворчун. — Они попросили сову что-нибудь придумать».',
    'The shutter', '“The shadow frightened the islanders,” Grumble mumbled in his sleep. “They asked the owl to do something.”'],
  // Volcano: the proof.
  ['Эхо', 'Ты видела её: девять хвостов из света. Она сказала: «Ты выросла». Но вы не знакомы… правда?',
    'Echo', 'You saw her: nine tails of light. She said “you have grown”. But you have never met… have you?'],
  ['Сто ночей', 'Фонарь разбился за сто ночей до твоего рождения. Искры не рождаются так долго. Если только кто-то не берёг одну.',
    'A hundred nights', 'The Lantern broke a hundred nights before you were born. Sparks do not take that long. Unless someone was keeping one safe.'],
  ['Клад дракона', 'Среди блестяшек лежит медная петля от заслонки. В ней застряло перо. Совиное.',
    'The hoard', 'Among the shinies lies a brass hinge from a shutter. Caught in it: a feather. An owl’s.'],
  ['Почерк смотрителя', '«Закрыл заднее стекло. Только на одну ночь. Мгла не заметит». Следующие страницы пустые.',
    'The keeper’s hand', '“Shut the back pane. Only for one night. The Gloom will not notice.” The following pages are blank.'],
  ['Дракон помнит', '«Она билась в стекло всю ночь, — шепчет Уголь. — Не тень. Лиса. Она хотела впустить подругу обратно».',
    'The drake remembers', '“She beat on the glass all night,” Cinder whispers. “Not the shadow. The fox. She wanted to let her friend back in.”'],
  // Citadel: the truth and the farewell.
  ['Признание', 'Фоня плачет: «Это я. Я закрыл заслонку. Заря разбила стекло, чтобы открыть, и сгорела дотла. Я боялся тебе сказать».',
    'Confession', 'Fonya weeps: “It was me. I shut the pane. Zarya broke the glass to open it, and burned away. I was afraid to tell you.”'],
  ['Последняя искра', 'Одна искра не погасла. Мгла сто ночей грела её в темноте, где никто не видел. А потом положила под дуб.',
    'The last spark', 'One spark did not die. The Gloom warmed it for a hundred nights in the dark where no one looked. Then she laid it under the oak.'],
  ['Кто укрыл тебя', 'Тебя укрыла тень. Та самая, с которой ты идёшь сражаться.',
    'Who tucked you in', 'It was the shadow that tucked you in. The very one you are going to fight.'],
  ['Мама', 'Заря — не легенда. Её свет — это ты. Она знала, что может не вернуться, и всё равно ударила в стекло.',
    'Mother', 'Zarya is no legend. Her light is you. She knew she might not come back, and struck the glass anyway.'],
  ['Свет во все стороны', 'Фонарь горит и вперёд, и назад. Мгла больше не за спиной. Но за морем, там, где не было островов, зажёгся второй огонёк. Кто его зажёг?',
    'Light every way', 'The Lantern shines forward and back. The Gloom is no longer behind. Yet across the sea, where there were no islands, a second light has woken. Who lit it?'],
  // The quiet shore: who keeps what others forget.
  ['Переправа', 'Мгла несла вас через море всю ночь. На берегу на каждом столбике — банка с огоньком. Одна подписана: «Первый снег».',
    'The crossing', 'The Gloom carried you over the sea all night. On the shore, a jar of light on every post. One is labelled “First snow”.'],
  ['Чужие банки', '«Смех мельника». «Как пахнет бабушкин пирог». Кто-то подписал их все, старательно, кривыми буквами.',
    'Other people’s jars', '“The miller’s laugh.” “How grandma’s pie smells.” Someone labelled every one, carefully, in crooked letters.'],
  ['Тишина', 'Ты зовёшь мамин голос, а там тихо. Фоня молча садится рядом и никуда не уходит.',
    'Silence', 'You reach for Mama’s voice and find only quiet. Fonya sits down beside you and does not leave.'],
  ['Пустая полка', 'Ни на одной банке нет имени собирателя. Полка для его собственных воспоминаний пуста.',
    'The empty shelf', 'No jar carries the collector’s name. The shelf for its own memories is bare.'],
  ['Тишка', 'Он берёг чужое тепло, потому что своего ему никто не оставил. Теперь у него есть имя. А у тебя — мамины слова: «в темноте тебя тоже любят».',
    'Hush', 'It guarded other people’s warmth because no one had left it any. Now it has a name. And you have Mama’s words: “you are loved in the dark too”.'],
];

// Short teasers on the map; a locked island keeps its secret.
export const TEASERS = [
  ['Кто оставил следы у Фонаря?', 'Who left the paw prints by the Lantern?'],
  ['Чья ленточка вмёрзла в лёд?', 'Whose ribbon is frozen in the ice?'],
  ['Что прячет дракон в своём кладе?', 'What does the drake hide in his hoard?'],
  ['Почему Мгла плакала?', 'Why was the Gloom crying?'],
  ['Кто зажёг второй огонь?', 'Who lit the second light?'],
];
