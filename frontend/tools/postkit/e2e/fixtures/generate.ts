const SECTIONS = 40;

const section = (index: number) => `## Section ${index + 1} heading

Paragraph ${index + 1} of the generated post keeps the layout busy with enough prose to wrap across several lines on a narrow column, and mentions an inline <Emoji icon="cool" /> emoji.

- generated item one for section ${index + 1}
- generated item two with **bold** and _italic_ text

<Callout icon="smarty">
	Callout number ${index + 1} inside the generated post.
</Callout>

<Image src={banner} alt="Generated image ${index + 1}">
	Caption ${index + 1}
</Image>

<Carousel>
	<Image src={banner} alt="Carousel slide A ${index + 1}" />
	<Image src={banner} alt="Carousel slide B ${index + 1}" />
</Carousel>
`;

export const generateLargePost = (fixture: string) => {
	const frontmatter = fixture.slice(0, fixture.indexOf("---", 3) + 3);
	const body = Array.from({ length: SECTIONS }, (_, index) =>
		section(index),
	).join("\n");
	return `${frontmatter.replace("*Fixture* post", "*Large* fixture post")}

import banner from "./banner.avif";

${body}`;
};

export const largeSectionCount = SECTIONS;
