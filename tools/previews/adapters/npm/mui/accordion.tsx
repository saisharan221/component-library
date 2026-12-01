// @type accordion
// @title Accordion
// @description Basic accordion with expandable sections.
// @doc https://mui.com/material-ui/react-accordion/
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Typography from "@mui/material/Typography";

export default function AccordionBasic() {
  return (
    <div style={{ width: "100%", maxWidth: 520 }}>
      {[1, 2, 3].map((n) => (
        <Accordion key={n} defaultExpanded={n === 1}>
          <AccordionSummary
            expandIcon={<span aria-hidden>▾</span>}
            aria-controls={`panel${n}-content`}
            id={`panel${n}-header`}
          >
            <Typography component="span">Accordion {n}</Typography>
          </AccordionSummary>
          <AccordionDetails>
            Lorem ipsum dolor sit amet, consectetur adipiscing elit. Suspendisse malesuada lacus ex,
            sit amet blandit leo lobortis eget.
          </AccordionDetails>
        </Accordion>
      ))}
    </div>
  );
}
