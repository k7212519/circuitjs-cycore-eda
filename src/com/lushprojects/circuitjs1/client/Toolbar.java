package com.lushprojects.circuitjs1.client;

import com.google.gwt.resources.client.TextResource;
import com.google.gwt.user.client.ui.Button;
import com.google.gwt.user.client.ui.FlowPanel;
import com.google.gwt.user.client.ui.PopupPanel;
import com.lushprojects.circuitjs1.client.util.Locale;

import java.util.HashMap;

public class Toolbar extends FlowPanel {
    private final IconResources icons = IconResources.INSTANCE;
    private final HashMap<String, Button> tools = new HashMap<>();
    private final Button resistorButton;
    private final Button deleteButton;
    private Button activeButton;

    public Toolbar() {
        setStyleName("toolbar-panel");
        addTool(icons.select(), "Select", "Select");
        add(action(icons.undo(), "Undo", "undo"));
        addTool(icons.wire(), "Wire", "WireElm").addStyleName("group-start");
        resistorButton = addTool(icons.resistor(), "Resistor", "ResistorElm");
        addTool(icons.led(), "LED", "LEDElm");
        addTool(icons.ground(), "Ground", "GroundElm");
        addTool(icons.voltage(), "Supply", "RailElm");
        addTool(icons.voltage2(), "DC Source", "DCVoltageElm");
        addTool(icons.capacitor(), "Capacitor", "CapacitorElm");
        addTool(icons.switchIcon(), "Switch", "SwitchElm");
        addTool(icons.transistor(), "NPN", "NTransistorElm");
        add(createLogicGateDropdown());

        deleteButton = action(icons.trash(), "Delete", "delete");
        deleteButton.addStyleName("delete-tool");
        deleteButton.setVisible(false);
        add(deleteButton);
        highlightButton("Select");
    }

    private void setIcon(Button button, TextResource icon, String title) {
        button.setHTML(icon.getText());
        button.setTitle(title);
        button.getElement().setAttribute("aria-label", title);
    }

    private Button action(TextResource icon, String caption, String command) {
        Button button = new Button();
        button.setStyleName("tool-button");
        setIcon(button, icon, Locale.LS(caption));
        button.addClickHandler(event -> new MyCommand("edit", command).execute());
        return button;
    }

    private Button addTool(TextResource icon, String caption, String key) {
        Button button = new Button();
        button.setStyleName("tool-button");
        String title = CirSim.theSim.getLabelTextForClass(key);
        setIcon(button, icon, Locale.LS(title == null ? caption : title));
        button.getElement().setAttribute("aria-pressed", "false");
        button.addClickHandler(event -> {
            String command = button == activeButton || key.equals("Select") ? "select" : key;
            new MyCommand("main", command).execute();
        });
        tools.put(key, button);
        add(button);
        return button;
    }

    public void highlightButton(String key) {
        if (activeButton != null)
            activeButton.getElement().setAttribute("aria-pressed", "false");
        activeButton = tools.get(key);
        if (activeButton != null)
            activeButton.getElement().setAttribute("aria-pressed", "true");
    }

    public void setEuroResistors(boolean euro) {
        resistorButton.setHTML((euro ? icons.euroResistor() : icons.resistor()).getText());
    }

    public void setDeleteVisible(boolean visible) {
        deleteButton.setVisible(visible);
    }

    private Button createLogicGateDropdown() {
        Button trigger = new Button();
        trigger.setStyleName("tool-button gate-trigger");
        setIcon(trigger, icons.andGate(), Locale.LS("Logic Gates"));
        trigger.getElement().setAttribute("aria-expanded", "false");

        PopupPanel popup = new PopupPanel(true);
        popup.setStyleName("gate-popup");
        popup.addAutoHidePartner(trigger.getElement());
        FlowPanel options = new FlowPanel();
        popup.setWidget(options);
        addGate(options, popup, trigger, icons.andGate(), "AND", "AndGateElm");
        addGate(options, popup, trigger, icons.orGate(), "OR", "OrGateElm");
        addGate(options, popup, trigger, icons.notGate(), "NOT", "InverterElm");
        addGate(options, popup, trigger, icons.xorGate(), "XOR", "XorGateElm");
        popup.addCloseHandler(event -> trigger.getElement().setAttribute("aria-expanded", "false"));
        trigger.addClickHandler(event -> {
            if (popup.isShowing()) {
                popup.hide();
            } else {
                popup.showRelativeTo(trigger);
                trigger.getElement().setAttribute("aria-expanded", "true");
            }
        });
        return trigger;
    }

    private void addGate(FlowPanel options, PopupPanel popup, Button trigger,
                         TextResource icon, String caption, String key) {
        Button item = new Button();
        item.setStyleName("gate-option");
        String title = CirSim.theSim.getLabelTextForClass(key);
        setIcon(item, icon, Locale.LS(title == null ? caption : title));
        item.addClickHandler(event -> {
            setIcon(trigger, icon, item.getTitle());
            popup.hide();
            new MyCommand("main", key).execute();
        });
        tools.put(key, trigger);
        options.add(item);
    }
}
